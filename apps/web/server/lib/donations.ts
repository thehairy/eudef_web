/**
 * Punkteshop, Paket 6: Spenden (der einfache Weg). Knöpfe führen zu PayPal; ein Superuser trägt jeden Eingang ein.
 * Regeln in @eudef/domain donations.ts. Ein erreichtes Spendenziel schaltet (abschaltbar) einen Credits-Bonus für alle
 * im Folgezeitraum frei: syncDonationBonus pflegt dafür ein globales Event in den Credits-Regeln.
 */
import { and, asc, desc, eq, gte, isNotNull, lte, schema as s } from '@eudef/db'
import {
  countedAmount, DONATIONS_SETTING, type DonationInput, donationInputError, type DonationSettings, donationSettingsError, donationDay,
  goalProgress, normalizeDonationSettings, periodKey, periodLabel, periodRange, suggestedFee, syncDonationEvents,
} from '@eudef/domain'
import { loadCreditsSettings, saveCreditsSettings } from './credits.ts'
import { type Actor, ServiceError } from './member-admin.ts'
import type { Db } from './people.ts'

type Row = typeof s.donation.$inferSelect

export async function loadDonationSettings(db: Db): Promise<DonationSettings> {
  const [row] = await db.select({ value: s.setting.value }).from(s.setting).where(eq(s.setting.key, DONATIONS_SETTING)).limit(1)
  return normalizeDonationSettings(row?.value)
}

export async function saveDonationSettings(db: Db, actor: Actor, patch: Partial<DonationSettings>, now = new Date()): Promise<DonationSettings> {
  const before = await loadDonationSettings(db)
  const next = normalizeDonationSettings({ ...before, ...patch })
  const err = donationSettingsError(next)
  if (err) throw new ServiceError(err, 400)
  await db.insert(s.setting).values({ key: DONATIONS_SETTING, value: next, updatedById: actor.id }).onDuplicateKeyUpdate({ set: { value: next, updatedById: actor.id } })
  await db.insert(s.auditLog).values({ actorId: actor.id, action: 'donations.settings', entity: 'setting', entityId: DONATIONS_SETTING, data: { ...next } })
  await syncDonationBonus(db, actor, now)
  return next
}

/** Was je Spende für das Ziel zählt */
const counted = (r: Pick<Row, 'amount' | 'fee'>, st: DonationSettings) => countedAmount(r.amount, r.fee, st.minAmount)

/** Summe je Zeitraum (nur Zeiträume mit Spenden) */
async function totalsByPeriod(db: Db, st: DonationSettings, fromDay?: string): Promise<Map<string, number>> {
  const rows = await db.select({ amount: s.donation.amount, fee: s.donation.fee, receivedOn: s.donation.receivedOn }).from(s.donation)
    .where(fromDay ? gte(s.donation.receivedOn, fromDay) : undefined)
  const out = new Map<string, number>()
  for (const r of rows) {
    const k = periodKey(r.receivedOn, st.goal.period)
    out.set(k, (out.get(k) ?? 0) + counted(r, st))
  }
  return out
}

/**
 * Credits-Bonus nach dem Stand der Spenden: erreichte Ziele bekommen ein globales Event im Folgezeitraum. Ein schon
 * angefangener Bonus bleibt, auch wenn eine Spende später gelöscht wird. Ändert nur etwas, wenn sich die Liste ändert.
 */
export async function syncDonationBonus(db: Db, actor: Actor, now = new Date()): Promise<boolean> {
  const [st, credits] = await Promise.all([loadDonationSettings(db), loadCreditsSettings(db)])
  const today = donationDay(now)
  // Nur Ziele, deren Folgezeitraum noch nicht vorbei ist: ab dem Beginn des vorigen Zeitraums reicht
  const totals = await totalsByPeriod(db, st, previousStart(today, st))
  const reached = [...totals].filter(([k, sum]) => goalProgress(st, k, sum).reached).map(([k]) => k).sort()
  const events = syncDonationEvents(credits.config.events, st, reached, today)
  if (JSON.stringify(events) === JSON.stringify(credits.config.events)) return false
  await saveCreditsSettings(db, actor, { config: { ...credits.config, events } }, now)
  await db.insert(s.auditLog).values({ actorId: actor.id, action: 'donations.bonus', entity: 'setting', entityId: 'credits', data: { reached, events: events.filter(e => e.id.startsWith('spende-')).map(e => e.id) } })
  return true
}

/** Erster Tag des Zeitraums vor dem heutigen */
function previousStart(today: string, st: DonationSettings): string {
  const cur = periodRange(periodKey(today, st.goal.period)).from
  const d = new Date(`${cur}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() - 1)
  return periodRange(periodKey(d.toISOString().slice(0, 10), st.goal.period)).from
}

/** Stand des Ziels im aktuellen Zeitraum; Spender mit Zustimmung, wenn eingestellt */
export async function goalStatus(db: Db, st: DonationSettings, now = new Date()) {
  const key = periodKey(donationDay(now), st.goal.period)
  const { from, to } = periodRange(key)
  const rows = await db.select({ amount: s.donation.amount, fee: s.donation.fee, named: s.donation.named, callsign: s.member.callsign })
    .from(s.donation).leftJoin(s.member, eq(s.member.id, s.donation.memberId))
    .where(and(gte(s.donation.receivedOn, from), lte(s.donation.receivedOn, to)))
  const sum = rows.reduce((a, r) => a + counted(r, st), 0)
  const donors = st.showNames ? [...new Set(rows.filter(r => r.named && r.callsign).map(r => r.callsign!))].sort((a, b) => a.localeCompare(b, 'de')) : []
  const credits = await loadCreditsSettings(db)
  const today = donationDay(now)
  const active = credits.config.events.find(e => e.id.startsWith('spende-') && e.from <= today && e.to >= today) ?? null
  const planned = credits.config.events.find(e => e.id.startsWith('spende-') && e.from > today) ?? null
  return {
    ...goalProgress(st, key, sum),
    count: rows.length,
    donors,
    bonus: st.bonus.enabled
      ? { factor: st.bonus.factor, active: active ? { title: active.title, to: active.to } : null, planned: planned ? { title: planned.title, from: planned.from } : null }
      : null,
  }
}

/** Für die Seite eines Mitglieds: Ziel, Knöpfe, eigene Spenden */
export async function donationsView(db: Db, memberId: number, now = new Date()) {
  const st = await loadDonationSettings(db)
  const mine = await db.select().from(s.donation).where(eq(s.donation.memberId, memberId)).orderBy(desc(s.donation.receivedOn), desc(s.donation.id))
  return {
    enabled: st.enabled,
    recipient: st.recipient,
    hint: st.hint,
    buttons: st.buttons,
    places: st.places,
    minAmount: st.minAmount,
    goal: st.enabled && st.publicSum && st.goal.amount + Object.keys(st.goal.overrides).length > 0 ? await goalStatus(db, st, now) : null,
    mine: mine.map(r => ({ id: r.id, amount: r.amount, fee: r.fee, counted: counted(r, st), receivedOn: r.receivedOn, method: r.method, named: r.named, period: periodLabel(periodKey(r.receivedOn, st.goal.period)) })),
  }
}

/** Zustimmung zur Nennung ändert das Mitglied selbst */
export async function setDonationNamed(db: Db, memberId: number, id: number, named: boolean) {
  const [row] = await db.select({ memberId: s.donation.memberId }).from(s.donation).where(eq(s.donation.id, id)).limit(1)
  if (!row || row.memberId !== memberId) throw new ServiceError('Diese Spende gibt es nicht.', 404)
  await db.update(s.donation).set({ named }).where(eq(s.donation.id, id))
  return { ok: true }
}

/** Öffentlich (Landingpage): nur Zeitraum, Ziel und Summe */
export async function publicDonationGoal(db: Db, now = new Date()) {
  const st = await loadDonationSettings(db)
  if (!st.enabled || !st.places.landing || !st.publicSum) return null
  const g = await goalStatus(db, st, now)
  if (!g.goal) return null
  return { label: g.label, goal: g.goal, counted: g.counted, pct: g.pct, reached: g.reached }
}

/** Adminpanel › Shop › Spenden */
export async function donationsAdmin(db: Db, q: { period?: string } = {}, now = new Date()) {
  const st = await loadDonationSettings(db)
  const [rows, members, totals] = await Promise.all([
    db.select({
      id: s.donation.id, memberId: s.donation.memberId, callsign: s.member.callsign, amount: s.donation.amount, fee: s.donation.fee, receivedOn: s.donation.receivedOn,
      method: s.donation.method, reference: s.donation.reference, named: s.donation.named, note: s.donation.note, createdAt: s.donation.createdAt,
    }).from(s.donation).leftJoin(s.member, eq(s.member.id, s.donation.memberId))
      .where(q.period ? and(gte(s.donation.receivedOn, periodRange(q.period).from), lte(s.donation.receivedOn, periodRange(q.period).to)) : undefined)
      .orderBy(desc(s.donation.receivedOn), desc(s.donation.id)).limit(500),
    db.select({ id: s.member.id, callsign: s.member.callsign }).from(s.member).where(eq(s.member.kind, 'person')).orderBy(asc(s.member.callsign)),
    totalsByPeriod(db, st),
  ])
  const periods = [...totals].sort((a, b) => b[0].localeCompare(a[0])).map(([k, sum]) => goalProgress(st, k, sum))
  return {
    settings: st,
    goal: await goalStatus(db, st, now),
    periods,
    members,
    donations: rows.map(r => ({ ...r, counted: counted(r, st), callsign: r.memberId ? r.callsign ?? 'gelöscht' : null, createdAt: r.createdAt.toISOString() })),
    suggestFee: { pct: st.fee.pct, fixed: st.fee.fixed, example: suggestedFee(1000, st.fee) },
  }
}

export async function saveDonation(db: Db, actor: Actor, id: number | null, input: DonationInput, now = new Date()) {
  const err = donationInputError(input, donationDay(now))
  if (err) throw new ServiceError(err, 400)
  if (input.memberId != null) {
    const [m] = await db.select({ kind: s.member.kind }).from(s.member).where(eq(s.member.id, input.memberId)).limit(1)
    if (!m || m.kind !== 'person') throw new ServiceError('Dieses Mitglied gibt es nicht.', 400)
  }
  const reference = input.reference.trim() || null
  if (reference) {
    const [dup] = await db.select({ id: s.donation.id }).from(s.donation).where(and(eq(s.donation.reference, reference), isNotNull(s.donation.reference))).limit(1)
    if (dup && dup.id !== id) throw new ServiceError('Eine Spende mit dieser Referenz ist schon eingetragen.', 409)
  }
  const values = {
    memberId: input.memberId, amount: input.amount, fee: input.fee, receivedOn: input.receivedOn, method: input.method, reference, named: input.named, note: input.note.trim(),
  }
  let did = id
  if (id) {
    const [row] = await db.select({ id: s.donation.id }).from(s.donation).where(eq(s.donation.id, id)).limit(1)
    if (!row) throw new ServiceError('Diese Spende gibt es nicht mehr.', 404)
    await db.update(s.donation).set(values).where(eq(s.donation.id, id))
  }
  else {
    const [res] = await db.insert(s.donation).values({ ...values, createdById: actor.id })
    did = res.insertId
  }
  await db.insert(s.auditLog).values({ actorId: actor.id, action: id ? 'donation.update' : 'donation.create', entity: 'donation', entityId: String(did), data: { amount: input.amount, fee: input.fee, receivedOn: input.receivedOn, memberId: input.memberId } })
  const bonus = await syncDonationBonus(db, actor, now)
  return { id: did!, bonus }
}

export async function deleteDonation(db: Db, actor: Actor, id: number, now = new Date()) {
  const [row] = await db.select().from(s.donation).where(eq(s.donation.id, id)).limit(1)
  if (!row) throw new ServiceError('Diese Spende gibt es nicht mehr.', 404)
  await db.delete(s.donation).where(eq(s.donation.id, id))
  await db.insert(s.auditLog).values({ actorId: actor.id, action: 'donation.delete', entity: 'donation', entityId: String(id), data: { amount: row.amount, receivedOn: row.receivedOn, memberId: row.memberId } })
  await syncDonationBonus(db, actor, now)
  return { ok: true }
}
