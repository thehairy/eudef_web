/**
 * Punkteshop, Paket 4: Anfragen (individuelle Items und Dienstleistungen). Ablauf und Regeln: @eudef/domain
 * shop-requests.ts. Geld: individuelle Items werden vorgemerkt (Vormerkung `request`, Bezug `request:<id>`) und beim
 * Freischalten abgebucht; Dienstleistungen buchen die Anfragegebühr sofort und den vereinbarten Preis bei Zustimmung.
 * Freigeschaltete bzw. verknüpfte Items landen als gekauftes Item in der Bibliothek und über den Spiegel in der Arma-DB.
 * Jeder Schritt steht im Verlauf (shop_request_entry) und meldet sich per Glocke (Käufer zusätzlich Discord „Shop“).
 */
import { and, asc, desc, eq, inArray, isNotNull, isNull, lte, ne, schema as s, sql } from '@eudef/db'
import {
  availableCredits, cancelSplit, isArsenalName, CLOSED_REQUEST_STATUSES, giftStatusLabel, itemChangeError, itemStatusLabel, OWNED_STATUSES, completeSplit, escrowOf, formatCredits, limitError, type MarketSplit, newRequestError, type PermissionKey, priorityLabel,
  priorityOptions, priorityPrice, priorityRank, priorityText, productVisible, requestActions, type RequestAction, type RequestKind, type RequestRole,
  type RequestState, type RequestStep, requestStatusLabel, roundsExhausted, scopeText, serviceCancelRefund, stepsError, type WeaponScope, WEAPON_POOLS,
} from '@eudef/domain'
import { book, chargeHold, loadCreditsSettings, placeHold, releaseHold } from './credits.ts'
import { ServiceError } from './member-admin.ts'
import { notifyMembers, resolveAudience } from './notifications.ts'
import { type Db, today } from './people.ts'
import { loadShopSettings, logPurchase, shopAccess, termsOf } from './shop.ts'
import { shopNotify } from './shop-notify.ts'
import { eventPrice } from './shop-discounts.ts'
import { giftFromRequest } from './shop-gifts.ts'

type Req = typeof s.shopRequest.$inferSelect

export interface RequestActor { id: number, callsign: string, isSuperuser: boolean, permissions: readonly string[] }

const REF = (id: number) => `request:${id}`
export const requestLink = (id: number) => `/portal/bibliothek?reiter=anfragen&anfrage=${id}`
export const requestAdminLink = (kind: RequestKind, id: number) => `/portal/admin/${kind === 'custom' ? 'individuell' : 'dienstleistungen'}?anfrage=${id}`
/** Marktplatz: der Anbieter (Mitglied) bearbeitet Aufträge unter Meine Bibliothek › Marktplatz */
export const marketSellerLink = (id: number) => `/portal/bibliothek?reiter=marktplatz&anfrage=${id}`
export const marketAdminLink = (id: number) => `/portal/admin/marktplatz?reiter=auftraege&anfrage=${id}`
const providerLink = (r: Req) => (r.market ? marketSellerLink(r.id) : requestAdminLink(r.kind, r.id))
export const REQUEST_PERMISSION: Record<RequestKind, PermissionKey> = { custom: 'shop.custom', service: 'shop.services' }
const KIND_LABEL: Record<RequestKind, string> = { custom: 'Individuelles Item', service: 'Dienstleistung' }

const poolsOf = (v: string) => v.split(',').map(x => x.trim()).filter(isArsenalName)
const stateOf = (r: Req): RequestState => ({ kind: r.kind, status: r.status, turn: r.turn, infoRequested: r.infoRequested, hasOffer: r.offerPrice != null, market: r.market, dispute: r.dispute })
const prioRule = (r: Req) => ({ mode: r.prioMode, value: r.prioValue })
/** Preis einer Dienstleistung mit Priorität (Angebot bzw. Gegenvorschlag) */
const withPriority = (r: Req, base: number) => priorityPrice(base, r.priority, prioRule(r), prioRule(r))

async function balanceOf(db: Db, memberId: number) {
  const [b] = await db.select({ balance: s.creditBalance.balance, held: s.creditBalance.held }).from(s.creditBalance).where(eq(s.creditBalance.memberId, memberId)).limit(1)
  return { account: !!b, balance: b?.balance ?? 0, available: availableCredits(b?.balance ?? 0, b?.held ?? 0) }
}

export async function requestOf(db: Db, id: number): Promise<Req> {
  const [r] = await db.select().from(s.shopRequest).where(eq(s.shopRequest.id, id)).limit(1)
  if (!r) throw new ServiceError('Diese Anfrage gibt es nicht.', 404)
  return r
}

/** Wer Anfragen dieser Art bearbeiten darf (mit Recht oder Superuser) */
export async function requestStaff(db: Db, kind: RequestKind): Promise<number[]> {
  return resolveAudience(db, { careerIds: [], postIds: [], memberIds: [], permissions: [REQUEST_PERMISSION[kind]] })
}

export async function addEntry(db: Db, requestId: number, e: { authorId: number | null, role: 'buyer' | 'provider' | 'system', kind: string, text: string, price?: number | null, data?: Record<string, unknown> | null }, now: Date) {
  await db.insert(s.shopRequestEntry).values({ requestId, authorId: e.authorId, role: e.role, kind: e.kind, text: e.text.slice(0, 4000), price: e.price ?? null, data: e.data ?? null, createdAt: now })
  await db.update(s.shopRequest).set({ updatedAt: now }).where(eq(s.shopRequest.id, requestId))
}

/**
 * Glocke an die Gegenseite: Käufer (mit Discord „Shop“) oder Anbieter bzw. alle Bearbeiter dieser Art; auf dem
 * Marktplatz ist der Anbieter ein Mitglied und bekommt dieselbe Shop-Nachricht wie ein Käufer
 */
export async function tell(db: Db, r: Req, to: RequestRole, title: string, body: string, now: Date, dedupe?: string) {
  if (to === 'buyer') {
    await shopNotify(db, [r.memberId], { title, body, link: requestLink(r.id), dedupeKey: dedupe }, now)
    return
  }
  if (r.market) {
    if (r.providerId) await shopNotify(db, [r.providerId], { title, body, link: providerLink(r), dedupeKey: dedupe }, now)
    return
  }
  const ids = r.providerId ? [r.providerId] : (await requestStaff(db, r.kind)).filter(id => id !== r.memberId)
  if (ids.length) await notifyMembers(db, ids, { title, body, link: providerLink(r), dedupeKey: dedupe }, now)
}

/* ------------------------------------------------------------------ Anlegen */

export interface NewRequestInput {
  productId: number
  title: string
  description: string
  className?: string
  priority?: 'normal' | 'high' | 'low'
  /** Paket 5: individuelles Item als Geschenk für diese Person */
  giftToId?: number | null
  giftMessage?: string
}

/** Anfrage stellen: individuell = Preis vormerken, Dienstleistung = Anfragegebühr sofort abbuchen */
export async function createRequest(db: Db, memberId: number, input: NewRequestInput, now = new Date(), opts: { market?: boolean } = { market: true }) {
  const [p] = await db.select().from(s.shopProduct).where(eq(s.shopProduct.id, input.productId)).limit(1)
  if (!p || !productVisible(p, today(now))) throw new ServiceError('Dieses Produkt gibt es nicht (mehr).', 404)
  if (p.type !== 'custom' && p.type !== 'service') throw new ServiceError('Dieses Produkt kauft man über den Warenkorb.', 409)
  const kind: RequestKind = p.type
  const title = input.title.trim()
  const description = input.description.trim()
  const className = (input.className ?? '').trim()
  const err = newRequestError(kind, { title, description, className })
  if (err) throw new ServiceError(err, 400)
  const access = await shopAccess(db, memberId)
  if (!access.rankOk) throw new ServiceError('Den Shop kannst du erst ab dem eingestellten Rang nutzen.', 403)
  if (kind === 'custom' && !access.steamOk) throw new ServiceError('Bitte zuerst dein Steam-Konto im Profil verknüpfen, damit das Item im Arsenal ankommt.', 403)
  const terms = termsOf(p)
  // Marktplatz: Anbieter ist das Mitglied, das das Angebot eingestellt hat
  const market = p.marketStatus != null
  if (market && !opts.market) throw new ServiceError('Dieses Produkt gibt es nicht (mehr).', 404)
  if (market && p.sellerId === memberId) throw new ServiceError('Dein eigenes Angebot kannst du nicht anfragen.', 409)
  const priority = kind === 'service' ? (input.priority ?? 'normal') : 'normal'
  if (!priorityOptions(terms).includes(priority)) throw new ServiceError('Diese Priorität gibt es bei diesem Produkt nicht.', 400)
  const st = await loadShopSettings(db)
  // Individuell: Festpreis nach Events (Aktionen und Gutscheine gelten nur im Warenkorb)
  const priced = kind === 'custom' ? await eventPrice(db, p, now) : null
  const price = priced?.price ?? p.price
  const giftToId = input.giftToId ?? null
  if (giftToId != null) {
    if (kind !== 'custom') throw new ServiceError('Dienstleistungen lassen sich nicht verschenken.', 409)
    if (giftToId === memberId) throw new ServiceError('Dir selbst kannst du nichts schenken.', 400)
    const to = await shopAccess(db, giftToId)
    if (!to.rankOk) throw new ServiceError('Diese Person darf den Shop noch nicht nutzen und kann nicht beschenkt werden.', 409)
  }

  const id = await db.transaction(async (tx) => {
    // Zeilensperren: Konto und Produkt, damit Kaufgrenze und Stückzahl auch bei gleichzeitigen Anfragen halten
    const [bal] = await tx.select({ balance: s.creditBalance.balance, held: s.creditBalance.held }).from(s.creditBalance).where(eq(s.creditBalance.memberId, memberId)).for('update')
    if (!bal) throw new ServiceError('Du hast noch kein Credits-Konto.', 409)
    if (bal.balance < 0) throw new ServiceError('Dein Konto ist im Minus. Solange kannst du nichts anfragen.', 409)
    const [prod] = await tx.select({ sold: s.shopProduct.sold, stock: s.shopProduct.stock, limit: s.shopProduct.limitPerMember }).from(s.shopProduct).where(eq(s.shopProduct.id, p.id)).for('update')
    const [openAll] = await tx.select({ n: sql<number>`COUNT(*)`.mapWith(Number) }).from(s.shopRequest)
      .where(and(eq(s.shopRequest.productId, p.id), inArray(s.shopRequest.status, ['open', 'planning', 'working', 'prerelease'])))
    if (prod!.stock != null && prod!.sold + (openAll?.n ?? 0) >= prod!.stock) throw new ServiceError('Ausverkauft.', 409)
    if (prod!.limit != null) {
      const [mineReq] = await tx.select({ n: sql<number>`COUNT(*)`.mapWith(Number) }).from(s.shopRequest)
        .where(and(eq(s.shopRequest.productId, p.id), eq(s.shopRequest.memberId, memberId), ne(s.shopRequest.status, 'rejected'), ne(s.shopRequest.status, 'cancelled')))
      if ((mineReq?.n ?? 0) >= prod!.limit) throw new ServiceError(`Höchstens ${prod!.limit}× je Mitglied.`, 409)
    }
    const available = availableCredits(bal.balance, bal.held)
    const need = kind === 'custom' ? price : terms.requestFee
    if (need > available) throw new ServiceError(`Nicht genug verfügbare Credits: ${formatCredits(need)} nötig, ${formatCredits(available)} verfügbar.`, 409)
    const rule = priority === 'high' ? terms.prioHigh : terms.prioLow
    const [ins] = await tx.insert(s.shopRequest).values({
      kind, productId: p.id, productName: p.name, memberId, providerId: market ? p.sellerId : kind === 'service' ? terms.providerId : null, status: 'open', turn: 'provider',
      title, description, className: kind === 'custom' ? className : '', priority, prioMode: rule.mode, prioValue: priority === 'normal' ? 0 : rule.value,
      price, fee: kind === 'service' ? terms.requestFee : 0, rejectionFee: kind === 'custom' ? terms.rejectionFee : 0,
      giftToId, giftMessage: giftToId != null ? (input.giftMessage ?? '').trim().slice(0, 500) : '',
      market, marketFeePct: market ? st.marketFeePct : 0,
      refundPct: terms.planningRefundPct, linkItem: terms.linkItem, maxRounds: terms.maxRounds ?? st.requestRounds,
      deadlineDays: terms.deadlineDays ?? st.requestDeadlineDays, dueAt: new Date(now.getTime() + (terms.deadlineDays ?? st.requestDeadlineDays) * 86_400_000),
      createdAt: now, updatedAt: now,
    })
    const rid = (ins as unknown as { insertId: number }).insertId
    if (kind === 'custom') {
      await placeHold(tx, { memberId, kind: 'request', ref: REF(rid), amount: price, note: `Individuelles Item: ${title}${priced?.rule ? ` (Event ${priced.rule.title})` : ''}` }, now)
    }
    else if (terms.requestFee > 0) {
      await book(tx, { memberId, amount: -terms.requestFee, source: 'request', ref: REF(rid), note: `Anfragegebühr: ${title}`, dedupeKey: `request-fee:${rid}` }, now)
    }
    await tx.insert(s.shopRequestEntry).values({
      requestId: rid, authorId: memberId, role: 'buyer', kind: 'request', text: description,
      data: kind === 'custom' ? { className } : { priority }, createdAt: now,
    })
    await logPurchase(tx, { memberId, action: kind === 'custom' ? 'request.custom' : 'request.service', actorId: memberId, amount: need, note: `${KIND_LABEL[kind]} angefragt: ${title}`, data: { requestId: rid } }, now)
    return rid
  })
  const r = await requestOf(db, id)
  await tell(db, r, 'provider', market ? 'Neuer Auftrag auf dem Marktplatz' : `Neue Anfrage: ${KIND_LABEL[kind]}`, `„${title}“ (${p.name})${kind === 'service' && priority !== 'normal' ? `, Priorität ${priorityLabel(priority)}` : ''}.`, now, `request-new:${id}`)
  return { id }
}

/* ------------------------------------------------------------------ Ansehen */

async function namesOf(db: Db, ids: (number | null)[]) {
  const list = [...new Set(ids.filter((x): x is number => x != null))]
  const rows = list.length ? await db.select({ id: s.member.id, callsign: s.member.callsign }).from(s.member).where(inArray(s.member.id, list)) : []
  return new Map(rows.map(r => [r.id, r.callsign]))
}

function summaryOf(r: Req, names: Map<number, string>) {
  return {
    id: r.id,
    kind: r.kind,
    status: r.status,
    statusLabel: requestStatusLabel(stateOf(r)),
    turn: r.turn,
    infoRequested: r.infoRequested,
    title: r.title,
    productId: r.productId,
    productName: r.productName,
    buyer: { id: r.memberId, callsign: names.get(r.memberId) ?? 'gelöscht' },
    provider: r.providerId ? { id: r.providerId, callsign: names.get(r.providerId) ?? 'gelöscht' } : null,
    priority: r.priority,
    priorityLabel: priorityLabel(r.priority),
    price: r.price,
    offerPrice: r.offerPrice,
    offerTotal: r.offerPrice != null ? withPriority(r, r.offerPrice) : null,
    paid: r.paid,
    round: r.round,
    maxRounds: r.maxRounds,
    dueAt: r.dueAt?.toISOString() ?? null,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
    closedAt: r.closedAt?.toISOString() ?? null,
    market: r.market,
    dispute: r.dispute,
  }
}

/** Rolle und erlaubte Schritte der ansehenden Person */
function viewerActions(r: Req, viewer: RequestActor, role: RequestRole): RequestAction[] {
  if (role === 'buyer') return viewer.id === r.memberId ? requestActions(stateOf(r), 'buyer') : []
  if (!canProvide(r, viewer)) return []
  // Marktplatz: nur der Anbieter selbst handelt; Prüfer und Streitklärer kommentieren (Streit klären: shop-market.ts)
  if (r.market && r.providerId !== viewer.id) return CLOSED_REQUEST_STATUSES.includes(r.status) ? [] : ['comment']
  // Bei einer zugeteilten Dienstleistung handeln nur die zuständige Person und Superuser; andere Bearbeiter kommentieren
  if (r.kind === 'service' && r.providerId && r.providerId !== viewer.id && !viewer.isSuperuser) return CLOSED_REQUEST_STATUSES.includes(r.status) ? [] : ['comment']
  return requestActions(stateOf(r), 'provider', r.kind === 'custom' || r.providerId != null)
}

function canProvide(r: Req, viewer: RequestActor) {
  if (r.market && r.memberId === viewer.id) return false
  if (r.market) return r.providerId === viewer.id || viewer.isSuperuser || viewer.permissions.includes('shop.services') || viewer.permissions.includes('shop.purchases')
  return viewer.isSuperuser || viewer.permissions.includes(REQUEST_PERMISSION[r.kind]) || r.providerId === viewer.id
}

/** Eine Anfrage mit Verlauf, Zeitplan und möglichen Schritten */
export async function requestView(db: Db, id: number, viewer: RequestActor, role: RequestRole) {
  const r = await requestOf(db, id)
  if (role === 'buyer' && r.memberId !== viewer.id) throw new ServiceError('Diese Anfrage gibt es nicht.', 404)
  if (role === 'provider' && !canProvide(r, viewer)) throw new ServiceError('Fehlende Berechtigung', 403)
  const [entries, steps, credits] = await Promise.all([
    db.select().from(s.shopRequestEntry).where(eq(s.shopRequestEntry.requestId, id)).orderBy(asc(s.shopRequestEntry.createdAt), asc(s.shopRequestEntry.id)),
    db.select().from(s.shopRequestStep).where(eq(s.shopRequestStep.requestId, id)).orderBy(asc(s.shopRequestStep.sort), asc(s.shopRequestStep.id)),
    loadCreditsSettings(db),
  ])
  const names = await namesOf(db, [r.memberId, r.providerId, ...entries.map(e => e.authorId)])
  const scopeClasses = poolsOf(r.scopeClasses)
  return {
    ...summaryOf(r, names),
    currency: credits.currency,
    role,
    actions: viewerActions(r, viewer, role),
    description: r.description,
    className: r.className,
    scope: r.scope as WeaponScope,
    scopeClasses,
    scopeText: scopeText(r.scope as WeaponScope, scopeClasses),
    prio: r.priority === 'normal' ? null : { mode: r.prioMode, value: r.prioValue, text: priorityText(prioRule(r), r.priority === 'high' ? 'high' : 'low', credits.currency) },
    offerEstimate: r.offerEstimate,
    counterPrice: r.counterPrice,
    fee: r.fee,
    rejectionFee: r.rejectionFee,
    refundPct: r.refundPct,
    refunded: r.refunded,
    linkItem: r.linkItem,
    itemId: r.itemId,
    prereleaseUrl: r.prereleaseUrl,
    closeReason: r.closeReason,
    giftTo: r.giftToId != null ? (await namesOf(db, [r.giftToId])).get(r.giftToId) ?? 'gelöscht' : null,
    /** Paket 6: Prüfer kann das freigeschaltete Item noch ändern (Klassenname, Limitierung) */
    canModify: role === 'provider' && r.kind === 'custom' && r.status === 'done' && (viewer.isSuperuser || viewer.permissions.includes('shop.custom'))
      && (await unlockedTarget(db, r)).ok,
    giftMessage: r.giftMessage,
    /** WUN-36: Stand des freigeschalteten Items (aktiv, deaktiviert, gelöscht, Geschenk offen) für alle Seiten */
    unlocked: await unlockedInfo(db, r),
    /** WUN-36: Prüfer darf das freigeschaltete Item deaktivieren, wieder aktivieren und löschen */
    canItemState: role === 'provider' && r.kind === 'custom' && r.status === 'done' && (viewer.isSuperuser || viewer.permissions.includes('shop.custom')),
    /** Was ein Storno durch den Käufer jetzt zurückgäbe */
    cancelRefund: r.market ? marketCancel(r, 'buyer').buyer : r.kind === 'service' ? serviceCancelRefund(r, 'buyer') : 0,
    /** Marktplatz: Gebühr, gehaltener Betrag, Aufteilung bei Storno und Abschluss, Streit */
    marketInfo: r.market
      ? {
          feePct: r.marketFeePct,
          escrow: escrowOf(r),
          payout: r.payout,
          fee: r.marketFee,
          cancelBuyer: marketCancel(r, 'buyer'),
          complete: completeSplit(escrowOf(r), r.marketFeePct),
          disputeAt: r.disputeAt?.toISOString() ?? null,
        }
      : null,
    entries: entries.map(e => ({
      id: e.id, role: e.role, kind: e.kind, text: e.text, price: e.price, data: e.data as Record<string, unknown> | null,
      author: e.authorId ? names.get(e.authorId) ?? 'gelöscht' : 'Portal', at: e.createdAt.toISOString(),
    })),
    steps: steps.map(x => ({ id: x.id, title: x.title, dueOn: x.dueOn, status: x.status })),
  }
}

/** Eigene Anfragen (Bibliothek › Anfragen) */
export async function myRequests(db: Db, memberId: number) {
  const [rows, credits] = await Promise.all([
    db.select().from(s.shopRequest).where(eq(s.shopRequest.memberId, memberId)).orderBy(desc(s.shopRequest.updatedAt), desc(s.shopRequest.id)),
    loadCreditsSettings(db),
  ])
  const names = await namesOf(db, [memberId, ...rows.map(r => r.providerId)])
  return { currency: credits.currency, requests: rows.map(r => ({ ...summaryOf(r, names), myTurn: r.status === 'open' && r.turn === 'buyer' })) }
}

/** Liste für Adminpanel › Shop › Individuelle Items bzw. Dienstleistungen: aktive nach Priorität und Frist */
export async function requestsAdmin(db: Db, kind: RequestKind, viewer: RequestActor, filter: 'active' | 'closed' | 'mine' = 'active') {
  const closed = [...CLOSED_REQUEST_STATUSES]
  const where = and(
    eq(s.shopRequest.kind, kind),
    // Marktplatz-Aufträge laufen zwischen Mitgliedern (Adminpanel › Shop › Marktplatz)
    eq(s.shopRequest.market, false),
    filter === 'closed' ? inArray(s.shopRequest.status, closed) : sql`${s.shopRequest.status} NOT IN (${sql.join(closed.map(c => sql`${c}`), sql`, `)})`,
    filter === 'mine' ? eq(s.shopRequest.providerId, viewer.id) : undefined,
  )
  const [rows, credits] = await Promise.all([
    db.select().from(s.shopRequest).where(where).orderBy(desc(s.shopRequest.updatedAt)).limit(300),
    loadCreditsSettings(db),
  ])
  const names = await namesOf(db, rows.flatMap(r => [r.memberId, r.providerId]))
  // WUN-36: deaktivierte bzw. gelöschte Items in der Liste kennzeichnen
  const itemIds = rows.map(r => r.itemId).filter((x): x is number => x != null)
  const items = itemIds.length
    ? await db.select({ id: s.shopPurchaseItem.id, status: s.shopPurchaseItem.status, disabledAt: s.shopPurchaseItem.disabledAt }).from(s.shopPurchaseItem).where(inArray(s.shopPurchaseItem.id, itemIds))
    : []
  const itemState = (id: number | null) => {
    const i = id != null ? items.find(x => x.id === id) : null
    if (!i) return null
    return !OWNED_STATUSES.includes(i.status) ? 'removed' as const : i.disabledAt ? 'disabled' as const : null
  }
  const list = rows.map(r => ({ ...summaryOf(r, names), providerTurn: r.status !== 'open' || r.turn === 'provider', itemState: itemState(r.itemId) }))
  if (filter !== 'closed') {
    list.sort((a, b) => priorityRank(a.priority) - priorityRank(b.priority) || Number(b.providerTurn) - Number(a.providerTurn)
      || (a.dueAt ?? '9999').localeCompare(b.dueAt ?? '9999') || a.id - b.id)
  }
  const open = rows.filter(r => r.status === 'open' && r.turn === 'provider').length
  return { currency: credits.currency, open, requests: list }
}

/* ------------------------------------------------------------------ Schritte */

export interface RequestActionInput {
  action: RequestAction
  comment?: string
  price?: number
  estimate?: string
  scope?: WeaponScope
  scopeClasses?: string[]
  className?: string
  chargeFee?: boolean
  url?: string
  classNames?: string[]
  steps?: RequestStep[]
}

/** Stand nur ändern, wenn er sich seit dem Laden nicht geändert hat (gleichzeitige Klicks) */
export async function move(db: Db, r: Req, set: Partial<typeof s.shopRequest.$inferInsert>, now: Date) {
  const [res] = await db.update(s.shopRequest).set({ ...set, updatedAt: now })
    .where(and(
      eq(s.shopRequest.id, r.id), eq(s.shopRequest.status, r.status), eq(s.shopRequest.turn, r.turn), eq(s.shopRequest.round, r.round),
      r.dispute ? eq(s.shopRequest.dispute, r.dispute) : isNull(s.shopRequest.dispute),
    ))
  if (!(res as unknown as { affectedRows: number }).affectedRows) throw new ServiceError('Die Anfrage hat sich inzwischen geändert. Bitte neu laden.', 409)
}

const due = (r: Req, now: Date) => new Date(now.getTime() + r.deadlineDays * 86_400_000)
const need = (v: string | undefined, what: string) => {
  const t = (v ?? '').trim()
  if (t.length < 3) throw new ServiceError(`Bitte ${what} angeben.`, 400)
  return t.slice(0, 2000)
}

/** Neues gekauftes Item aus einer Anfrage (freigeschaltet bzw. verknüpft); geht über den Spiegel in die Arma-DB */
async function grantItem(db: Db, r: Req, x: { classNames: string[], scope: WeaponScope, scopeClasses: string[], price: number, entryId: number | null }, now: Date) {
  const [pur] = await db.insert(s.shopPurchase).values({ memberId: r.memberId, total: x.price, entryId: x.entryId, createdAt: now })
  const purchaseId = (pur as unknown as { insertId: number }).insertId
  const [ins] = await db.insert(s.shopPurchaseItem).values({
    purchaseId, memberId: r.memberId, productId: r.productId, name: r.title.slice(0, 128), type: r.kind, price: x.price, status: 'active',
    classNames: x.classNames, scope: x.scope, scopeClasses: x.scope === 'alle' ? '' : x.scopeClasses.join(','), startedAt: now, createdAt: now,
  })
  const itemId = (ins as unknown as { insertId: number }).insertId
  if (r.productId) await db.update(s.shopProduct).set({ sold: sql`${s.shopProduct.sold} + 1` }).where(eq(s.shopProduct.id, r.productId))
  return { purchaseId, itemId }
}

/** Individuelles Item freischalten: Vormerkung abbuchen, Item mit Limitierung in die Bibliothek */
async function unlockCustom(db: Db, r: Req, actorId: number, scope: WeaponScope, scopeClasses: string[], className: string, now: Date): Promise<{ gift: boolean }> {
  if (r.giftToId != null) {
    // Geschenk: erst die Anfrage abschließen (Sperre), dann wird aus der Vormerkung ein Geschenk für die andere Person
    await move(db, r, { status: 'done', className, scope, scopeClasses: scope === 'alle' ? '' : scopeClasses.join(','), dueAt: null, closedAt: now }, now)
    const giftId = await giftFromRequest(db, r, { className, scope, scopeClasses }, now)
    await logPurchase(db, { memberId: r.memberId, action: 'request.gift', actorId, amount: r.price, note: `Individuelles Item freigeschaltet, wartet als Geschenk: ${r.title}`, data: { requestId: r.id, giftId } }, now)
    return { gift: true }
  }
  const entryId = await chargeHold(db, { memberId: r.memberId, kind: 'request', ref: REF(r.id), source: 'request', note: `Individuelles Item: ${r.title}`, fallback: r.price }, now)
  const { purchaseId, itemId } = await grantItem(db, r, { classNames: [className], scope, scopeClasses, price: r.price, entryId }, now)
  await move(db, r, { status: 'done', itemId, paid: r.price, className, scope, scopeClasses: scope === 'alle' ? '' : scopeClasses.join(','), dueAt: null, closedAt: now }, now)
  await logPurchase(db, { memberId: r.memberId, purchaseId, itemId, action: 'request.unlocked', actorId, amount: r.price, note: `Individuelles Item freigeschaltet: ${r.title} (${scopeText(scope, scopeClasses)})` }, now)
  return { gift: false }
}
const unlockedText = (r: Req, t: string, gift: boolean) => (gift
  ? `${t} ist freigeschaltet und wartet jetzt als Geschenk auf die Antwort. Bis dahin bleiben die Credits vorgemerkt.`
  : `${t} ist freigeschaltet (${formatCredits(r.price)} Credits abgebucht).`)

/** Ablehnen bzw. ablaufen lassen; individuell: Vormerkung frei, optional Ablehnungsgebühr */
async function closeRejected(db: Db, r: Req, reason: string, opts: { fee: boolean, actorId: number | null, status?: 'rejected' | 'cancelled' }, now: Date) {
  let fee = 0
  if (r.kind === 'custom') {
    await releaseHold(db, r.memberId, 'request', REF(r.id), now)
    if (opts.fee && r.rejectionFee > 0) {
      fee = r.rejectionFee
      await book(db, { memberId: r.memberId, amount: -fee, source: 'request', ref: REF(r.id), note: `Ablehnungsgebühr: ${r.title}`, dedupeKey: `request-reject:${r.id}` }, now)
    }
  }
  await move(db, r, { status: opts.status ?? 'rejected', dueAt: null, closedAt: now, closeReason: reason.slice(0, 512) }, now)
  await logPurchase(db, { memberId: r.memberId, action: opts.status === 'cancelled' ? 'request.cancelled' : 'request.rejected', actorId: opts.actorId, amount: fee || null, note: `${r.title}: ${reason}`, data: { requestId: r.id } }, now)
  return fee
}

/* ------------------------------------------------------------------ Marktplatz (Paket 6) */

/** Aufteilung bei Storno jetzt (gehaltener Betrag, Erstattungsanteil des Angebots, Gebühr laut Stand beim Anfragen) */
export const marketCancel = (r: Req, by: RequestRole) => cancelSplit({ status: r.status, escrow: escrowOf(r), refundPct: r.refundPct, feePct: r.marketFeePct }, by)

/** Wer auf dem Marktplatz Streit klärt (Einstellung): Personen mit dem Recht oder nur Superuser */
export async function marketMediatorIds(db: Db): Promise<number[]> {
  const st = await loadShopSettings(db)
  if (st.marketMediator !== 'superuser') return resolveAudience(db, { careerIds: [], postIds: [], memberIds: [], permissions: [st.marketMediator] })
  const su = await db.select({ id: s.member.id }).from(s.member).where(eq(s.member.isSuperuser, true))
  return resolveAudience(db, { careerIds: [], postIds: [], memberIds: su.map(x => x.id), permissions: [] })
}

/** Glocke an alle, die Streit klären dürfen, außer den Beteiligten */
export async function tellMediators(db: Db, r: Req, title: string, body: string, now: Date, dedupe?: string) {
  const ids = (await marketMediatorIds(db)).filter(id => id !== r.memberId && id !== r.providerId)
  if (ids.length) await notifyMembers(db, ids, { title, body, link: marketAdminLink(r.id), dedupeKey: dedupe }, now)
}

/**
 * Marktplatz: gehaltenen Betrag aufteilen (Käufer zurück, Anbieter nach Gebühr) und den Stand im selben Zug setzen.
 * Gibt es den Anbieter nicht mehr, bekommt der Käufer alles. `why` macht die Buchungen eindeutig.
 */
export async function settleMarket(db: Db, r: Req, split: MarketSplit, set: Partial<typeof s.shopRequest.$inferInsert>, why: 'cancel' | 'done' | 'resolve', actorId: number | null, now: Date): Promise<MarketSplit> {
  const sp = r.providerId ? split : { buyer: split.buyer + split.seller + split.fee, seller: 0, fee: 0 }
  await db.transaction(async (tx) => {
    await move(tx, r, { ...set, refunded: r.refunded + sp.buyer, payout: r.payout + sp.seller, marketFee: r.marketFee + sp.fee }, now)
    if (sp.buyer > 0) await book(tx, { memberId: r.memberId, amount: sp.buyer, source: 'refund', ref: REF(r.id), note: `Marktplatz: ${r.title}`, dedupeKey: `market-${why}-b:${r.id}` }, now)
    if (sp.seller > 0) await book(tx, { memberId: r.providerId!, amount: sp.seller, source: 'market', ref: REF(r.id), note: `Marktplatz: ${r.title}${sp.fee ? ` (Gebühr ${formatCredits(sp.fee)})` : ''}`, dedupeKey: `market-${why}-s:${r.id}` }, now)
  })
  if (sp.seller > 0) {
    await logPurchase(db, { memberId: r.providerId, action: 'market.payout', actorId, amount: sp.seller, note: `Marktplatz-Auszahlung: ${r.title}`, data: { requestId: r.id, fee: sp.fee, buyerId: r.memberId } }, now)
  }
  return sp
}

const splitText = (sp: MarketSplit) => [
  sp.buyer ? `${formatCredits(sp.buyer)} Credits zurück an den Käufer` : '',
  sp.seller ? `${formatCredits(sp.seller)} Credits an den Anbieter${sp.fee ? ` (Gebühr ${formatCredits(sp.fee)})` : ''}` : '',
].filter(Boolean).join(', ')

/**
 * Einen Schritt ausführen. `role` sagt, als wer: buyer = über /api/shop/requests (nur die eigene Anfrage),
 * provider = über das Adminpanel (Recht der Art, Superuser bzw. zuständige Person).
 */
export async function actOnRequest(db: Db, actor: RequestActor, id: number, role: RequestRole, input: RequestActionInput, now = new Date(), pools: readonly string[] = WEAPON_POOLS) {
  const r = await requestOf(db, id)
  if (role === 'buyer' && r.memberId !== actor.id) throw new ServiceError('Diese Anfrage gibt es nicht.', 404)
  if (role === 'provider' && !canProvide(r, actor)) throw new ServiceError('Fehlende Berechtigung', 403)
  const allowed = viewerActions(r, actor, role)
  if (!allowed.includes(input.action)) throw new ServiceError('Dieser Schritt geht gerade nicht.', 409)
  const comment = (input.comment ?? '').trim().slice(0, 2000)
  const me = { authorId: actor.id, role } as const
  const other: RequestRole = role === 'buyer' ? 'provider' : 'buyer'
  const t = `„${r.title}“`

  switch (input.action) {
    case 'comment': {
      const text = need(input.comment, 'einen Kommentar')
      await addEntry(db, r.id, { ...me, kind: 'comment', text }, now)
      await tell(db, r, other, 'Neuer Kommentar zur Anfrage', `${t}: ${text.slice(0, 160)}`, now)
      break
    }
    case 'take': {
      const [res] = await db.update(s.shopRequest).set({ providerId: actor.id, updatedAt: now }).where(and(eq(s.shopRequest.id, r.id), sql`${s.shopRequest.providerId} IS NULL`))
      if (!(res as unknown as { affectedRows: number }).affectedRows) throw new ServiceError('Jemand anderes hat die Anfrage schon übernommen.', 409)
      await addEntry(db, r.id, { authorId: actor.id, role: 'system', kind: 'take', text: `${actor.callsign} hat übernommen.` }, now)
      await tell(db, r, 'buyer', 'Anfrage übernommen', `${t} bearbeitet jetzt ${actor.callsign}.`, now, `request-take:${r.id}`)
      break
    }
    case 'cancel': {
      if (r.kind === 'custom') {
        await closeRejected(db, r, comment || 'vom Käufer storniert', { fee: false, actorId: actor.id, status: 'cancelled' }, now)
        await addEntry(db, r.id, { ...me, kind: 'cancel', text: comment || 'Storniert.' }, now)
        await tell(db, r, 'provider', 'Anfrage storniert', `${t} wurde vom Käufer storniert.`, now)
        break
      }
      if (r.market) {
        const sp = await settleMarket(db, r, marketCancel(r, role), {
          status: 'cancelled', dueAt: null, closedAt: now, dispute: null,
          closeReason: (comment || (role === 'buyer' ? 'vom Käufer storniert' : 'vom Anbieter storniert')).slice(0, 512),
        }, 'cancel', actor.id, now)
        await addEntry(db, r.id, { ...me, kind: 'cancel', text: comment || 'Storniert.', price: sp.buyer || null, data: { ...sp } }, now)
        await logPurchase(db, { memberId: r.memberId, action: 'request.cancelled', actorId: actor.id, amount: sp.buyer || null, note: `${r.title}: ${role === 'buyer' ? 'Käufer' : 'Anbieter'} storniert (Marktplatz)`, data: { requestId: r.id, ...sp } }, now)
        const money = splitText(sp)
        await tell(db, r, other, 'Auftrag storniert', `${t} wurde ${role === 'buyer' ? 'vom Käufer' : 'vom Anbieter'} storniert${money ? `: ${money}` : ''}.${comment ? ` ${comment}` : ''}`, now)
        if (r.dispute) await tellMediators(db, r, 'Streit erledigt', `${t} wurde storniert, der Streit ist damit erledigt.`, now)
        break
      }
      const refund = serviceCancelRefund(r, role)
      if (refund > 0) await book(db, { memberId: r.memberId, amount: refund, source: 'refund', ref: REF(r.id), note: `Storno: ${r.title}`, dedupeKey: `request-cancel:${r.id}` }, now)
      await move(db, r, { status: 'cancelled', dueAt: null, closedAt: now, refunded: r.refunded + refund, closeReason: (comment || (role === 'buyer' ? 'vom Käufer storniert' : 'vom Anbieter storniert')).slice(0, 512) }, now)
      await addEntry(db, r.id, { ...me, kind: 'cancel', text: comment || 'Storniert.', price: refund || null }, now)
      await logPurchase(db, { memberId: r.memberId, action: 'request.cancelled', actorId: actor.id, amount: refund || null, note: `${r.title}: ${role === 'buyer' ? 'Käufer' : 'Anbieter'} storniert`, data: { requestId: r.id } }, now)
      await tell(db, r, other, 'Anfrage storniert', `${t} wurde ${role === 'buyer' ? 'vom Käufer' : 'vom Anbieter'} storniert${refund ? `, ${formatCredits(refund)} Credits zurück` : ''}.${comment ? ` ${comment}` : ''}`, now)
      break
    }
    /* ---------------- individuelles Item */
    case 'unlock': {
      const className = (input.className ?? r.className).trim()
      if (!/^[\w.-]{1,255}$/.test(className)) throw new ServiceError(`„${className}“ ist kein gültiger Klassenname.`, 400)
      const { gift } = await unlockCustom(db, r, actor.id, 'alle', [], className, now)
      await addEntry(db, r.id, { ...me, kind: 'unlock', text: comment || 'Freigeschaltet.', data: { className } }, now)
      await db.update(s.shopRequest).set({ providerId: actor.id }).where(eq(s.shopRequest.id, r.id))
      await tell(db, r, 'buyer', 'Individuelles Item freigeschaltet', `${unlockedText(r, t, gift)}${comment ? ` ${comment}` : ''}`, now, `request-done:${r.id}`)
      break
    }
    case 'limit': {
      const scope = input.scope ?? 'nur'
      const classes = [...new Set(input.scopeClasses ?? [])]
      const err = limitError(scope, classes, pools)
      if (err) throw new ServiceError(err, 400)
      await move(db, r, { scope, scopeClasses: classes.join(','), turn: 'buyer', round: r.round + 1, providerId: actor.id, dueAt: due(r, now), remindedAt: null }, now)
      await addEntry(db, r.id, { ...me, kind: 'limit', text: comment || `Umsetzbar ${scopeText(scope, classes)}.`, data: { scope, scopeClasses: classes } }, now)
      await tell(db, r, 'buyer', 'Limitierung vorgeschlagen', `${t} ist umsetzbar ${scopeText(scope, classes)}. Bitte annehmen oder mit Gegenvorschlag ablehnen.`, now)
      break
    }
    case 'reject': {
      const text = need(input.comment, 'eine Begründung')
      const fee = await closeRejected(db, r, text, { fee: !!input.chargeFee, actorId: actor.id }, now)
      await addEntry(db, r.id, { ...me, kind: 'reject', text, price: fee || null }, now)
      await tell(db, r, 'buyer', 'Anfrage abgelehnt', `${t} wurde abgelehnt: ${text}${fee ? ` Ablehnungsgebühr ${formatCredits(fee)} Credits.` : ' Die vorgemerkten Credits sind wieder frei.'}`, now, `request-reject:${r.id}`)
      break
    }
    case 'accept': {
      const { gift } = await unlockCustom(db, r, actor.id, r.scope as WeaponScope, poolsOf(r.scopeClasses), r.className, now)
      await addEntry(db, r.id, { ...me, kind: 'accept', text: comment || 'Limitierung angenommen.' }, now)
      await tell(db, r, 'provider', 'Limitierung angenommen', `${t} ist freigeschaltet.`, now)
      await tell(db, r, 'buyer', 'Individuelles Item freigeschaltet', unlockedText(r, t, gift), now, `request-done:${r.id}`)
      break
    }
    case 'decline': {
      const text = need(input.comment, 'einen Kommentar oder Gegenvorschlag')
      if (roundsExhausted(r.round, r.maxRounds)) {
        await closeRejected(db, r, `Keine Einigung nach ${r.maxRounds} Runden`, { fee: false, actorId: actor.id }, now)
        await addEntry(db, r.id, { ...me, kind: 'decline', text }, now)
        await addEntry(db, r.id, { authorId: null, role: 'system', kind: 'status', text: `Abgelehnt: keine Einigung nach ${r.maxRounds} Runden. Die vorgemerkten Credits sind wieder frei.` }, now)
        await tell(db, r, 'provider', 'Anfrage beendet', `${t}: keine Einigung nach ${r.maxRounds} Runden.`, now)
        await tell(db, r, 'buyer', 'Anfrage beendet', `${t}: keine Einigung nach ${r.maxRounds} Runden. Die vorgemerkten Credits sind wieder frei.`, now, `request-reject:${r.id}`)
        break
      }
      await move(db, r, { turn: 'provider', dueAt: due(r, now), remindedAt: null }, now)
      await addEntry(db, r.id, { ...me, kind: 'decline', text }, now)
      await tell(db, r, 'provider', 'Limitierung abgelehnt', `${t}: ${text.slice(0, 160)}`, now)
      break
    }
    /* ---------------- Dienstleistung */
    case 'offer': {
      const price = Math.trunc(input.price ?? -1)
      if (!(price >= 0 && price <= 1_000_000)) throw new ServiceError('Bitte einen Preis ab 0 angeben.', 400)
      const estimate = (input.estimate ?? '').trim()
      if (!estimate) throw new ServiceError('Bitte die geschätzte Zeit angeben.', 400)
      if (roundsExhausted(r.round, r.maxRounds)) throw new ServiceError(`Es gibt keine Runde mehr (höchstens ${r.maxRounds}).`, 409)
      if (r.market) {
        const max = (await loadShopSettings(db)).marketMaxPrice
        if (withPriority(r, price) > max) throw new ServiceError(`Auf dem Marktplatz höchstens ${formatCredits(max)} Credits.`, 400)
      }
      await move(db, r, { offerPrice: price, offerEstimate: estimate.slice(0, 128), turn: 'buyer', round: r.round + 1, infoRequested: false, providerId: r.providerId ?? actor.id, dueAt: due(r, now), remindedAt: null }, now)
      const total = withPriority(r, price)
      await addEntry(db, r.id, { ...me, kind: 'offer', text: comment, price, data: { estimate, total } }, now)
      await tell(db, r, 'buyer', 'Neues Angebot', `${t}: ${formatCredits(total)} Credits, ${estimate}.${comment ? ` ${comment.slice(0, 120)}` : ''}`, now)
      break
    }
    case 'info': {
      const text = need(input.comment, 'die Rückfrage')
      // Die Frist läuft weiter (kein neues Datum)
      await move(db, r, { infoRequested: true, turn: 'buyer', providerId: r.providerId ?? actor.id, remindedAt: null }, now)
      await addEntry(db, r.id, { ...me, kind: 'info', text }, now)
      await tell(db, r, 'buyer', 'Weitere Infos benötigt', `${t}: ${text.slice(0, 160)}`, now)
      break
    }
    case 'answer': {
      const text = need(input.comment, 'deine Antwort')
      await move(db, r, { infoRequested: false, turn: 'provider', dueAt: due(r, now), remindedAt: null }, now)
      await addEntry(db, r.id, { ...me, kind: 'answer', text }, now)
      await tell(db, r, 'provider', 'Antwort auf Rückfrage', `${t}: ${text.slice(0, 160)}`, now)
      break
    }
    case 'counter': {
      const price = Math.trunc(input.price ?? -1)
      if (!(price >= 0 && price <= 1_000_000)) throw new ServiceError('Bitte einen Preis ab 0 angeben.', 400)
      if (roundsExhausted(r.round, r.maxRounds)) {
        await move(db, r, { status: 'rejected', counterPrice: price, dueAt: null, closedAt: now, closeReason: `Keine Einigung nach ${r.maxRounds} Runden` }, now)
        await addEntry(db, r.id, { ...me, kind: 'counter', text: comment, price }, now)
        await addEntry(db, r.id, { authorId: null, role: 'system', kind: 'status', text: `Abgelehnt: keine Einigung nach ${r.maxRounds} Runden. Die Anfragegebühr bleibt.` }, now)
        await logPurchase(db, { memberId: r.memberId, action: 'request.rejected', note: `${r.title}: keine Einigung`, data: { requestId: r.id } }, now)
        await tell(db, r, 'provider', 'Anfrage beendet', `${t}: keine Einigung nach ${r.maxRounds} Runden.`, now)
        await tell(db, r, 'buyer', 'Anfrage beendet', `${t}: keine Einigung nach ${r.maxRounds} Runden.`, now)
        break
      }
      await move(db, r, { counterPrice: price, turn: 'provider', dueAt: due(r, now), remindedAt: null }, now)
      await addEntry(db, r.id, { ...me, kind: 'counter', text: comment, price }, now)
      await tell(db, r, 'provider', 'Gegenvorschlag', `${t}: ${formatCredits(price)} Credits.${comment ? ` ${comment.slice(0, 120)}` : ''}`, now)
      break
    }
    case 'agree': {
      if (r.offerPrice == null) throw new ServiceError('Es gibt noch kein Angebot.', 409)
      const total = withPriority(r, r.offerPrice)
      const bal = await balanceOf(db, r.memberId)
      if (bal.balance < 0) throw new ServiceError('Dein Konto ist im Minus. Solange kannst du nicht zustimmen.', 409)
      if (total > bal.available) throw new ServiceError(`Nicht genug verfügbare Credits: ${formatCredits(total)} nötig, ${formatCredits(bal.available)} verfügbar.`, 409)
      await move(db, r, { status: 'planning', paid: total, dueAt: null, remindedAt: null }, now)
      if (total > 0) await book(db, { memberId: r.memberId, amount: -total, source: 'request', ref: REF(r.id), note: `Dienstleistung: ${r.title}`, dedupeKey: `request-pay:${r.id}` }, now)
      if (r.productId) await db.update(s.shopProduct).set({ sold: sql`${s.shopProduct.sold} + 1` }).where(eq(s.shopProduct.id, r.productId))
      await addEntry(db, r.id, { ...me, kind: 'agree', text: comment || 'Angebot angenommen.', price: total }, now)
      await logPurchase(db, { memberId: r.memberId, action: 'request.agreed', actorId: actor.id, amount: total, note: `Dienstleistung vereinbart: ${r.title}`, data: { requestId: r.id } }, now)
      await tell(db, r, 'provider', 'Angebot angenommen', r.market
        ? `${t}: ${formatCredits(total)} Credits sind bezahlt und liegen beim Portal, bis du abschließt. Jetzt planen.`
        : `${t}: ${formatCredits(total)} Credits sind bezahlt. Jetzt planen.`, now)
      break
    }
    case 'steps': {
      const steps = (input.steps ?? []).map(x => ({ ...x, title: x.title.trim() }))
      const err = stepsError(steps)
      if (err) throw new ServiceError(err, 400)
      await db.transaction(async (tx) => {
        await tx.delete(s.shopRequestStep).where(eq(s.shopRequestStep.requestId, r.id))
        if (steps.length) await tx.insert(s.shopRequestStep).values(steps.map((x, sort) => ({ requestId: r.id, title: x.title, dueOn: x.dueOn, status: x.status, sort })))
      })
      await addEntry(db, r.id, { ...me, kind: 'steps', text: comment || `Zeitplan aktualisiert (${steps.length} Schritt${steps.length === 1 ? '' : 'e'}).` }, now)
      await tell(db, r, 'buyer', 'Zeitplan aktualisiert', `${t}: ${steps.filter(x => x.status === 'done').length} von ${steps.length} Schritten erledigt.`, now, `request-steps:${r.id}:${now.toISOString().slice(0, 13)}`)
      break
    }
    case 'start': {
      await move(db, r, { status: 'working' }, now)
      await addEntry(db, r.id, { ...me, kind: 'status', text: comment || 'In Arbeit.' }, now)
      await tell(db, r, 'buyer', 'Dienstleistung in Arbeit', `${t} ist jetzt in Arbeit. Stornieren gibt ab jetzt nichts mehr zurück.`, now, `request-start:${r.id}`)
      break
    }
    case 'prerelease': {
      const url = (input.url ?? '').trim()
      if (url && !/^https?:\/\/\S{3,500}$/.test(url)) throw new ServiceError('Bitte einen Link mit http:// oder https:// angeben.', 400)
      if (!url && !comment) throw new ServiceError('Bitte einen Link oder einen Kommentar zur Testversion angeben.', 400)
      await move(db, r, { status: 'prerelease', prereleaseUrl: url || r.prereleaseUrl }, now)
      await addEntry(db, r.id, { ...me, kind: 'prerelease', text: comment || 'Testversion bereit.', data: url ? { url } : null }, now)
      await tell(db, r, 'buyer', 'Testversion bereit', `${t}: Testversion zum Ansehen${url ? ` (${url})` : ''}. Kommentare sind willkommen.`, now)
      break
    }
    case 'complete': {
      if (r.market) {
        const sp = await settleMarket(db, r, completeSplit(escrowOf(r), r.marketFeePct), { status: 'done', closedAt: now }, 'done', actor.id, now)
        await addEntry(db, r.id, { ...me, kind: 'complete', text: comment || 'Abgeschlossen.' }, now)
        if (sp.seller || sp.fee) await addEntry(db, r.id, { authorId: null, role: 'system', kind: 'payout', text: `${splitText(sp)}.`, price: sp.seller, data: { ...sp } }, now)
        await logPurchase(db, { memberId: r.memberId, action: 'request.done', actorId: actor.id, note: `Marktplatz-Auftrag abgeschlossen: ${r.title}`, data: { requestId: r.id } }, now)
        await tell(db, r, 'buyer', 'Auftrag abgeschlossen', `${t} ist fertig.${comment ? ` ${comment.slice(0, 120)}` : ''}`, now, `request-done:${r.id}`)
        break
      }
      const classNames = [...new Set((input.classNames ?? []).map(c => c.trim()).filter(Boolean))]
      if (classNames.length && !r.linkItem) throw new ServiceError('Bei diesem Produkt wird kein Item verknüpft.', 400)
      const bad = classNames.find(c => !/^[\w.-]{1,255}$/.test(c))
      if (bad) throw new ServiceError(`„${bad}“ ist kein gültiger Klassenname.`, 400)
      if (classNames.length > 30) throw new ServiceError('Höchstens 30 Klassennamen.', 400)
      let itemId: number | null = null
      if (classNames.length) {
        const g = await grantItem(db, r, { classNames, scope: 'alle', scopeClasses: [], price: r.paid, entryId: null }, now)
        itemId = g.itemId
        await logPurchase(db, { memberId: r.memberId, purchaseId: g.purchaseId, itemId, action: 'request.item', actorId: actor.id, amount: null, note: `Item aus Dienstleistung: ${r.title}` }, now)
        // Der Verkauf zählt schon bei der Zustimmung
        if (r.productId) await db.update(s.shopProduct).set({ sold: sql`GREATEST(${s.shopProduct.sold} - 1, 0)` }).where(eq(s.shopProduct.id, r.productId))
      }
      await move(db, r, { status: 'done', itemId, closedAt: now }, now)
      await addEntry(db, r.id, { ...me, kind: 'complete', text: comment || 'Abgeschlossen.', data: classNames.length ? { classNames } : null }, now)
      await logPurchase(db, { memberId: r.memberId, action: 'request.done', actorId: actor.id, note: `Dienstleistung abgeschlossen: ${r.title}`, data: { requestId: r.id } }, now)
      await tell(db, r, 'buyer', 'Dienstleistung abgeschlossen', `${t} ist fertig.${classNames.length ? ' Das Item steht in deiner Bibliothek.' : ''}${comment ? ` ${comment.slice(0, 120)}` : ''}`, now, `request-done:${r.id}`)
      break
    }
    /* ---------------- Marktplatz: Streit */
    case 'dispute': {
      const text = need(input.comment, 'eine Beschreibung des Problems')
      await move(db, r, { dispute: role, disputeAt: now }, now)
      await addEntry(db, r.id, { ...me, kind: 'dispute', text }, now)
      await tell(db, r, other, 'Streit gemeldet', `${t}: ${text.slice(0, 160)} Bis zur Klärung geht nur noch Kommentieren.`, now)
      await tellMediators(db, r, 'Streit auf dem Marktplatz', `${t} (${role === 'buyer' ? 'Käufer' : 'Anbieter'} meldet): ${text.slice(0, 160)}`, now, `market-dispute:${r.id}:${now.toISOString()}`)
      break
    }
    case 'undispute': {
      await move(db, r, { dispute: null, disputeAt: null }, now)
      await addEntry(db, r.id, { ...me, kind: 'undispute', text: comment || 'Streit zurückgezogen.' }, now)
      await tell(db, r, other, 'Streit zurückgezogen', `${t}: es geht normal weiter.`, now)
      await tellMediators(db, r, 'Streit zurückgezogen', `${t}: der Streit wurde zurückgezogen.`, now)
      break
    }
    default:
      throw new ServiceError('Unbekannter Schritt.', 400)
  }
  return { ok: true }
}

/* ------------------------------------------------------------------ Paket 6: freigeschaltetes Item ändern */

type ItemTarget = { ok: true, itemId: number, ownerId: number, giftId: null } | { ok: true, itemId: null, ownerId: number, giftId: number } | { ok: false, reason: string }

/** Was eine Änderung trifft: das Item in der Bibliothek oder ein noch offenes Geschenk (dann das Geschenk selbst) */
async function unlockedTarget(db: Db, r: Req): Promise<ItemTarget> {
  let itemId = r.itemId
  if (itemId == null && r.giftToId != null) {
    const [g] = await db.select({ id: s.shopGift.id, status: s.shopGift.status, itemId: s.shopGift.itemId, toId: s.shopGift.toId }).from(s.shopGift)
      .where(eq(s.shopGift.requestId, r.id)).orderBy(desc(s.shopGift.id)).limit(1)
    if (!g) return { ok: false, reason: 'Zu dieser Anfrage gibt es kein Item.' }
    if (g.status === 'open') return { ok: true, itemId: null, ownerId: g.toId, giftId: g.id }
    if (g.status !== 'accepted' || g.itemId == null) return { ok: false, reason: 'Das Geschenk wurde nicht angenommen; es gibt kein Item.' }
    itemId = g.itemId
  }
  if (itemId == null) return { ok: false, reason: 'Zu dieser Anfrage gibt es kein Item.' }
  const [item] = await db.select({ status: s.shopPurchaseItem.status, memberId: s.shopPurchaseItem.memberId }).from(s.shopPurchaseItem).where(eq(s.shopPurchaseItem.id, itemId)).limit(1)
  if (!item || !OWNED_STATUSES.includes(item.status)) return { ok: false, reason: 'Das Item ist nicht mehr in der Bibliothek.' }
  return { ok: true, itemId, ownerId: item.memberId, giftId: null }
}

export interface ItemChangeInput { className: string, scope: WeaponScope, scopeClasses: string[], comment?: string }

/**
 * Freigeschaltetes individuelles Item ändern (Klassenname, Limitierung; Recht „Individuelle Items prüfen“). Das Item in
 * der Bibliothek ändert sich sofort; der Spiegel schreibt es beim nächsten Abgleich neu in die Arma-DB (neuer Klassenname:
 * alte Zeile raus, neue rein; gleiche Klasse: Zeile wird neu geschrieben). Steht im Verlauf, Besitzer und Käufer hören davon.
 */
export async function changeUnlockedItem(db: Db, actor: RequestActor, id: number, input: ItemChangeInput, now = new Date(), pools: readonly string[] = WEAPON_POOLS) {
  if (!actor.isSuperuser && !actor.permissions.includes('shop.custom')) throw new ServiceError('Fehlende Berechtigung', 403)
  const r = await requestOf(db, id)
  if (r.kind !== 'custom' || r.status !== 'done') throw new ServiceError('Ändern geht nur bei freigeschalteten individuellen Items.', 409)
  const className = input.className.trim()
  const scope = input.scope
  const classes = scope === 'alle' ? [] : [...new Set(input.scopeClasses)]
  const err = itemChangeError({ className, scope, scopeClasses: classes }, [...pools, ...poolsOf(r.scopeClasses)])
  if (err) throw new ServiceError(err, 400)
  const target = await unlockedTarget(db, r)
  if (!target.ok) throw new ServiceError(target.reason, 409)
  const before = { className: r.className, scope: r.scope as WeaponScope, scopeClasses: poolsOf(r.scopeClasses) }
  if (before.className === className && before.scope === scope && before.scopeClasses.join(',') === classes.join(',')) throw new ServiceError('Es hat sich nichts geändert.', 400)
  const set = { scope, scopeClasses: classes.join(',') }
  await db.transaction(async (tx) => {
    if (target.itemId != null) {
      await tx.update(s.shopPurchaseItem).set({ classNames: [className], ...set }).where(eq(s.shopPurchaseItem.id, target.itemId))
      // Gleicher Klassenname: Spiegelzeile vergessen, damit der Abgleich sie mit neuer Limitierung neu schreibt
      await tx.delete(s.shopArmaItem).where(and(eq(s.shopArmaItem.itemId, target.itemId), eq(s.shopArmaItem.className, className)))
    }
    else {
      await tx.update(s.shopGift).set({ classNames: [className], ...set }).where(eq(s.shopGift.id, target.giftId))
    }
    await tx.update(s.shopRequest).set({ className, ...set, updatedAt: now }).where(eq(s.shopRequest.id, r.id))
  })
  const what = `Klassenname ${className}, im Arsenal ${scopeText(scope, classes)}`
  const comment = (input.comment ?? '').trim().slice(0, 2000)
  await addEntry(db, r.id, { authorId: actor.id, role: 'provider', kind: 'modify', text: `${what}.${comment ? `\n${comment}` : ''}`, data: { before, after: { className, scope, scopeClasses: classes } } }, now)
  await logPurchase(db, { memberId: target.ownerId, itemId: target.itemId, action: 'request.modified', actorId: actor.id, note: `Individuelles Item geändert: ${r.title} (${what})`, data: { requestId: r.id, before } }, now)
  const body = `„${r.title}“: ${what}.${target.giftId ? ' Das Geschenk ist noch offen.' : ' Im Spiel nach dem nächsten Abgleich.'}${comment ? ` ${comment.slice(0, 120)}` : ''}`
  await shopNotify(db, [...new Set([target.ownerId, r.memberId])], { title: 'Individuelles Item geändert', body, link: target.giftId ? '/portal/bibliothek?reiter=geschenke' : '/portal/bibliothek?reiter=items' }, now)
  return { ok: true }
}

/* ------------------------------------------------------------------ WUN-36: Stand des freigeschalteten Items */

type ItemRow = typeof s.shopPurchaseItem.$inferSelect
export interface Unlocked { item: ItemRow | null, gift: { id: number, status: string, toId: number } | null }

/** Item einer freigeschalteten Anfrage (auch aus einem angenommenen Geschenk) bzw. das Geschenk, solange es keins gibt */
export async function unlockedOf(db: Db, r: Req): Promise<Unlocked> {
  if (r.kind !== 'custom' || r.status !== 'done') return { item: null, gift: null }
  let itemId = r.itemId
  let gift: Unlocked['gift'] = null
  if (itemId == null && r.giftToId != null) {
    const [g] = await db.select({ id: s.shopGift.id, status: s.shopGift.status, toId: s.shopGift.toId, itemId: s.shopGift.itemId }).from(s.shopGift)
      .where(eq(s.shopGift.requestId, r.id)).orderBy(desc(s.shopGift.id)).limit(1)
    if (g) gift = { id: g.id, status: g.status, toId: g.toId }
    itemId = g?.itemId ?? null
  }
  if (itemId == null) return { item: null, gift }
  const [item] = await db.select().from(s.shopPurchaseItem).where(eq(s.shopPurchaseItem.id, itemId)).limit(1)
  return { item: item ?? null, gift: item ? null : gift }
}

async function unlockedInfo(db: Db, r: Req) {
  const u = await unlockedOf(db, r)
  if (u.item) {
    const i = u.item
    const owned = OWNED_STATUSES.includes(i.status)
    const state = !owned ? 'ended' as const : i.disabledAt ? 'disabled' as const : 'active' as const
    return {
      state,
      label: state === 'ended' ? itemStatusLabel(i.status) : state === 'disabled' ? 'Deaktiviert' : 'Aktiv',
      note: state === 'disabled' ? i.disabledNote : '',
      at: (state === 'disabled' ? i.disabledAt : state === 'ended' ? i.endedAt : null)?.toISOString() ?? null,
      ownerId: i.memberId,
      owner: i.memberId === r.memberId ? null : (await namesOf(db, [i.memberId])).get(i.memberId) ?? 'gelöscht',
      paid: i.price,
      refunded: i.refunded,
      /** Höchste Erstattung beim Löschen (gezahlter Preis abzüglich Erstattetem) */
      maxRefund: owned ? Math.max(0, i.price - i.refunded) : 0,
    }
  }
  if (u.gift) {
    const open = u.gift.status === 'open'
    return { state: open ? 'gift' as const : 'ended' as const, label: open ? 'Geschenk offen' : `Geschenk ${giftStatusLabel(u.gift.status).toLowerCase()}`, note: '', at: null, ownerId: u.gift.toId, owner: null, paid: 0, refunded: 0, maxRefund: 0 }
  }
  return null
}

/* ------------------------------------------------------------------ Takt */

/**
 * Job shop:tick: offene Anfragen ohne Antwort bis zur Frist ablehnen (individuell: Ablehnungsgebühr, wenn der Käufer
 * am Zug war, laut bestätigter Annahme), und einmal vor Ablauf an die Frist erinnern.
 */
export async function runRequestTick(db: Db, now = new Date(), opts: { memberIds?: readonly number[] } = {}) {
  const out = { requestsExpired: 0, requestReminders: 0 }
  const scope = opts.memberIds ? inArray(s.shopRequest.memberId, opts.memberIds.length ? [...opts.memberIds] : [0]) : undefined
  const late = await db.select().from(s.shopRequest).where(and(eq(s.shopRequest.status, 'open'), isNotNull(s.shopRequest.dueAt), lte(s.shopRequest.dueAt, now), scope))
  for (const r of late) {
    const buyerLate = r.turn === 'buyer'
    try {
      const fee = await closeRejected(db, r, 'Frist abgelaufen', { fee: r.kind === 'custom' && buyerLate, actorId: null }, now)
      await addEntry(db, r.id, { authorId: null, role: 'system', kind: 'status', text: `Abgelehnt: keine Antwort bis zur Frist (${buyerLate ? 'Käufer' : 'Anbieter'} war am Zug).${fee ? ` Ablehnungsgebühr ${formatCredits(fee)} Credits.` : ''}` }, now)
      await tell(db, r, 'buyer', 'Anfrage abgelaufen', `„${r.title}“ ist abgelehnt, weil bis zur Frist keine Antwort kam.${fee ? ` Ablehnungsgebühr ${formatCredits(fee)} Credits.` : ''}`, now, `request-expired:${r.id}`)
      await tell(db, r, 'provider', 'Anfrage abgelaufen', `„${r.title}“ ist abgelehnt, weil bis zur Frist keine Antwort kam.`, now, `request-expired-p:${r.id}`)
      out.requestsExpired++
    }
    catch (e) {
      if (!(e instanceof ServiceError && e.status === 409)) throw e
    }
  }
  const st = await loadShopSettings(db)
  if (st.requestReminderHours > 0) {
    const soon = new Date(now.getTime() + st.requestReminderHours * 3_600_000)
    const rows = await db.select().from(s.shopRequest)
      .where(and(eq(s.shopRequest.status, 'open'), isNotNull(s.shopRequest.dueAt), lte(s.shopRequest.dueAt, soon), sql`${s.shopRequest.remindedAt} IS NULL`, scope))
    for (const r of rows) {
      const when = r.dueAt!.toLocaleString('de-DE', { timeZone: 'Europe/Berlin', dateStyle: 'short', timeStyle: 'short' })
      await tell(db, r, r.turn, 'Frist läuft bald ab', `„${r.title}“ wartet auf deine Antwort bis ${when} Uhr, sonst wird die Anfrage abgelehnt.`, now, `request-remind:${r.id}:${r.dueAt!.toISOString()}`)
      await db.update(s.shopRequest).set({ remindedAt: now }).where(eq(s.shopRequest.id, r.id))
      out.requestReminders++
    }
  }
  return out
}

/** Offene Anfragen je Person (Bibliothek, Kopfzahl) */
export async function openRequestCount(db: Db, memberId: number) {
  const [r] = await db.select({ n: sql<number>`COUNT(*)`.mapWith(Number) }).from(s.shopRequest)
    .where(and(eq(s.shopRequest.memberId, memberId), eq(s.shopRequest.status, 'open'), eq(s.shopRequest.turn, 'buyer')))
  return r?.n ?? 0
}
