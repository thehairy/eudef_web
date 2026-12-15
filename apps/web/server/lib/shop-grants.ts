/**
 * WUN-65: Items vergeben (Belohnungen, Gewinne). Wer „Käufe bestätigen und erstatten“ hat, gibt einer oder mehreren
 * Personen ein Produkt aus dem Katalog oder ein individuelles Item, ohne dass Credits fließen. Das Item steht wie gekauft
 * sofort aktiv in der Bibliothek (Preis 0, „Vergeben von …“ mit Grund) und kommt über den Spiegel (shop-arma.ts) in die
 * Spieler-Items. Kaufregeln (Rang des Produkts, Saison, Bestand, Kaufgrenze, Voraussetzung, Bestätigung) gelten nicht;
 * wer etwas Dauerhaftes schon besitzt, wird übersprungen, ein laufendes Abo wird verlängert. Regeln: @eudef/domain shop-grants.ts.
 */
import { and, eq, inArray, isNotNull, lte, ne, schema as s } from '@eudef/db'
import { applyTerm, CART_TYPES, grantError, type GrantInput, OWNED_STATUSES, plusDays, scopeText } from '@eudef/domain'
import { loadCreditsSettings } from './credits.ts'
import { type Actor, ServiceError } from './member-admin.ts'
import { shopNotify } from './shop-notify.ts'
import type { Db } from './people.ts'
import { logPurchase, shopMembers } from './shop.ts'

const LINK = '/portal/bibliothek?reiter=items'

/** Auswahl im Formular: alle, die den Shop nutzen dürfen */
export async function grantOptions(db: Db) {
  const [members, credits] = await Promise.all([shopMembers(db), loadCreditsSettings(db)])
  return { members, currency: credits.currency }
}

/** Was vergeben wird: festgeschrieben wie beim Kauf */
interface Granted {
  productId: number | null
  name: string
  type: 'permanent' | 'subscription' | 'seasonal' | 'custom'
  listPrice: number | null
  classNames: string[]
  scope: 'alle' | 'nur' | 'ausser'
  scopeClasses: string
  alwaysAllowed: boolean
  /** Laufzeit ab jetzt (Abo bzw. befristetes individuelles Item); null = dauerhaft */
  days: number | null
  /** Abo: gewählte Laufzeit, falls nicht die Hauptlaufzeit */
  periodDays: number | null
}

export interface GrantResult {
  /** Neu in der Bibliothek */
  granted: number
  /** Laufendes Abo verlängert */
  extended: number
  /** Nicht vergeben, mit Grund */
  skipped: { memberId: number, callsign: string, reason: string }[]
}

/**
 * Vergeben. `pools`: erlaubte Waffenklassen für die Limitierung eines individuellen Items (feste zehn oder Tabelle).
 * Alle Personen in einer Transaktion; wer nicht geht, steht mit Grund in `skipped`.
 */
export async function grantItems(db: Db, actor: Actor, input: GrantInput, opts: { pools?: readonly string[] } = {}, now = new Date()): Promise<GrantResult> {
  const err = grantError(input, opts.pools)
  if (err) throw new ServiceError(err, 400)
  const reason = input.reason.trim()
  const memberIds = [...new Set(input.memberIds)]
  const allowed = new Map((await shopMembers(db)).map(m => [m.id, m.callsign]))
  const names = new Map((await db.select({ id: s.member.id, callsign: s.member.callsign }).from(s.member).where(inArray(s.member.id, memberIds))).map(m => [m.id, m.callsign]))
  const out: GrantResult = { granted: 0, extended: 0, skipped: [] }
  const skip = (memberId: number, why: string) => out.skipped.push({ memberId, callsign: names.get(memberId) ?? 'gelöscht', reason: why })

  // Was vergeben wird: festgeschrieben wie beim Kauf (spätere Änderungen am Produkt ziehen über saveProduct nach)
  let what: Granted
  if (input.item.kind === 'product') {
    const [row] = await db.select().from(s.shopProduct).where(eq(s.shopProduct.id, input.item.productId)).limit(1)
    if (!row) throw new ServiceError('Dieses Produkt gibt es nicht mehr.', 404)
    if (!CART_TYPES.includes(row.type) || row.sellerId != null) throw new ServiceError('Individuelle Items und Dienstleistungen lassen sich nicht aus dem Katalog vergeben. Für ein eigenes Item „Individuelles Item“ wählen.', 409)
    const p = applyTerm(row, input.item.periodDays ?? null)
    if (input.item.periodDays != null && p.periodDays !== input.item.periodDays) throw new ServiceError('Diese Laufzeit gibt es bei diesem Abo nicht (mehr).', 400)
    const classNames = (await db.select({ c: s.shopProductClass.className }).from(s.shopProductClass).where(eq(s.shopProductClass.productId, row.id)).orderBy(s.shopProductClass.sort)).map(x => x.c)
    what = {
      productId: row.id, name: row.name, type: row.type as 'permanent' | 'subscription' | 'seasonal', listPrice: p.price, classNames, scope: row.scope,
      scopeClasses: row.scopeClasses, alwaysAllowed: row.alwaysAllowed, days: row.type === 'subscription' ? p.periodDays ?? 30 : null,
      periodDays: row.type === 'subscription' && p.onlyPct ? p.periodDays : null,
    }
  }
  else {
    const c = input.item
    what = {
      productId: null, name: c.name.trim(), type: 'custom', listPrice: null, classNames: c.classNames.map(x => x.trim()), scope: c.scope,
      scopeClasses: c.scope === 'alle' ? '' : c.scopeClasses.join(','), alwaysAllowed: c.alwaysAllowed, days: c.days, periodDays: null,
    }
  }
  const limited = what.scope === 'alle' ? '' : ` (${scopeText(what.scope, what.scopeClasses.split(','))})`

  const done: { memberId: number, until: Date | null, extended: boolean }[] = []
  await db.transaction(async (tx) => {
    const owned = what.productId == null
      ? []
      : await tx.select({ id: s.shopPurchaseItem.id, memberId: s.shopPurchaseItem.memberId, status: s.shopPurchaseItem.status, expiresAt: s.shopPurchaseItem.expiresAt, purchaseId: s.shopPurchaseItem.purchaseId })
          .from(s.shopPurchaseItem)
          .where(and(eq(s.shopPurchaseItem.productId, what.productId), inArray(s.shopPurchaseItem.memberId, memberIds), inArray(s.shopPurchaseItem.status, [...OWNED_STATUSES])))
          .for('update')
    for (const memberId of memberIds) {
      if (!names.has(memberId)) {
        skip(memberId, 'Diese Person gibt es nicht mehr.')
        continue
      }
      if (!allowed.has(memberId)) {
        skip(memberId, 'Darf den Shop nicht nutzen (Rang, ausgeschieden).')
        continue
      }
      const mine = owned.filter(o => o.memberId === memberId)
      if (mine.some(o => o.status === 'pending')) {
        skip(memberId, 'Ein Kauf davon wartet noch auf Bestätigung.')
        continue
      }
      const sub = mine.find(o => o.status === 'active' || o.status === 'paused')
      if (sub && what.type !== 'subscription') {
        skip(memberId, 'Besitzt das schon.')
        continue
      }
      if (sub) {
        // Laufendes Abo: um die Laufzeit verlängern (ab Ablauf, pausiert ab jetzt)
        const from = sub.status === 'active' && sub.expiresAt && sub.expiresAt > now ? sub.expiresAt : now
        const until = plusDays(from, what.days!)
        await tx.update(s.shopPurchaseItem).set({ status: 'active', expiresAt: until, pausedAt: null, endedAt: null, noticeAt: null }).where(eq(s.shopPurchaseItem.id, sub.id))
        await logPurchase(tx, { memberId, purchaseId: sub.purchaseId, itemId: sub.id, action: 'granted.extended', actorId: actor.id, amount: 0, note: `Vergeben (Verlängerung um ${what.days} Tage bis ${until.toISOString().slice(0, 10)}): ${reason}` }, now)
        done.push({ memberId, until, extended: true })
        out.extended++
        continue
      }
      const until = what.days ? plusDays(now, what.days) : null
      const [pur] = await tx.insert(s.shopPurchase).values({ memberId, total: 0, createdAt: now })
      const purchaseId = (pur as unknown as { insertId: number }).insertId
      const [ins] = await tx.insert(s.shopPurchaseItem).values({
        purchaseId, memberId, productId: what.productId, name: what.name, type: what.type, price: 0, listPrice: what.listPrice, status: 'active',
        classNames: what.classNames, scope: what.scope, scopeClasses: what.scopeClasses, alwaysAllowed: what.alwaysAllowed, periodDays: what.periodDays,
        // Vergebene Abos verlängern sich nicht von selbst auf Kosten der Person (einschalten kann sie es in der Bibliothek)
        autoRenew: false, startedAt: now, expiresAt: until, grantedById: actor.id, grantNote: reason.slice(0, 512), createdAt: now,
      })
      const itemId = (ins as unknown as { insertId: number }).insertId
      await logPurchase(tx, { memberId, purchaseId, itemId, action: 'granted', actorId: actor.id, amount: 0, note: `Vergeben: ${what.name}${limited}${until ? ` bis ${until.toISOString().slice(0, 10)}` : ''}: ${reason}` }, now)
      done.push({ memberId, until, extended: false })
      out.granted++
    }
  })
  for (const d of done) {
    const when = d.until ? d.until.toLocaleDateString('de-DE', { timeZone: 'Europe/Berlin' }) : null
    await shopNotify(db, [d.memberId], {
      title: d.extended ? 'Dein Abo wurde verlängert' : 'Du hast ein Item erhalten',
      body: `${actor.callsign} hat dir „${what.name}“ ${d.extended ? `verlängert bis ${when}` : `vergeben${when ? ` (bis ${when})` : ''}`}. Grund: ${reason.slice(0, 200)}`,
      link: LINK,
      dedupeKey: `shop-grant:${d.memberId}:${what.productId ?? what.name}:${now.toISOString()}`,
    }, now)
  }
  return out
}

/**
 * Befristete Items, die kein Abo sind (vergebene individuelle Items mit Laufzeit): nach Ablauf „Abgelaufen“. Der
 * Arma-Spiegel lässt sie schon ab `expires_at` weg; das hier hält die Bibliothek ehrlich. Teil des Takt-Jobs shop:tick.
 */
export async function expireFixedItems(db: Db, now = new Date(), opts: { memberIds?: readonly number[] } = {}): Promise<number> {
  const rows = await db.select().from(s.shopPurchaseItem).where(and(
    eq(s.shopPurchaseItem.status, 'active'), ne(s.shopPurchaseItem.type, 'subscription'), isNotNull(s.shopPurchaseItem.expiresAt), lte(s.shopPurchaseItem.expiresAt, now),
    opts.memberIds ? inArray(s.shopPurchaseItem.memberId, opts.memberIds.length ? [...opts.memberIds] : [0]) : undefined,
  ))
  for (const it of rows) {
    await db.update(s.shopPurchaseItem).set({ status: 'expired', endedAt: it.expiresAt }).where(and(eq(s.shopPurchaseItem.id, it.id), eq(s.shopPurchaseItem.status, 'active')))
    await logPurchase(db, { memberId: it.memberId, itemId: it.id, purchaseId: it.purchaseId, action: 'expired' }, now)
    await shopNotify(db, [it.memberId], { title: 'Item abgelaufen', body: `„${it.name}“ ist abgelaufen.`, link: LINK, dedupeKey: `shop-expired:${it.id}:${it.expiresAt!.toISOString()}` }, now)
  }
  return rows.length
}
