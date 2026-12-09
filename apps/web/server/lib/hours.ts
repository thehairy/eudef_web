/**
 * Stundenkonten (Phase 6): Einsatz- und Ausbildungszeit je Bereich, Stundennachweis bis Rolle und Mission,
 * besondere Zeiten, Stichtag letzte Beförderung und 06.2 Bereiche & Stundenverteilung.
 */
import { asc, eq, inArray, schema as s, sql, type Database } from '@eudef/db'
import { type AccountInput, type AreaAccount, type AreaDraft, areaIssues, type CalcRules, fmtHours, type HoursTotals, parseIsoDate, trainerFactorOf } from '@eudef/domain'
import { creditedParticipations, creditedTrainings } from './aar-credit.ts'
import { trainerFactor } from './aar.ts'
import { calcOr } from './calc-rules.ts'
import { PROMOTION_AREAS_SETTING, promotionAreas } from './promotions.ts'
import { type Actor, ServiceError } from './member-admin.ts'
import { loadMaster } from './mission-data.ts'
import { dropRulesUsing } from './milestones.ts'
import type { Db } from './people.ts'
import { notifyPerson } from './personnel-messages.ts'

type Tx = Parameters<Parameters<Database['transaction']>[0]>[0]

/** Teilnahmen und Ausbildungsbuchungen mit Gutschrift nach Zeitstaffel (aar-credit.ts) */
const participationsOf = (db: Db, memberIds: number[], calc: CalcRules) => creditedParticipations(db, memberIds, new Date(), { calc })
/** Zurückgehaltene Ausbildungszeit zählt erst nach dem Feedback */
const trainingsOf = async (db: Db, memberIds: number[], calc: CalcRules) => (await creditedTrainings(db, memberIds, new Date(), { calc })).filter(t => !t.held)

/** Stundenkonto und Summen nach der Rechenregel „Stunden“ (`calc.hours`) */
function accountWith(calc: CalcRules, input: AccountInput) {
  const account = calc.hours.account(input, calc.hours.distribute)
  return { account, totals: calc.hours.totals(input, account) }
}

/**
 * Stundenkonten mehrerer Mitglieder: je Mitglied Map Bereich → Einsatz-, Ausbildungs- und zurückgehaltene Zeit, dazu
 * die Summen wie im Stundennachweis. Ohne `calc` mit den Versionen der Rechenregeln, die gerade zählen.
 */
export async function accountsOf(db: Db, memberIds: number[], calc?: CalcRules) {
  const [master, C] = await Promise.all([loadMaster(db), calcOr(db, calc)])
  const [parts, trains, legacy, specials] = await Promise.all([
    participationsOf(db, memberIds, C),
    trainingsOf(db, memberIds, C),
    memberIds.length ? db.select().from(s.legacyHours).where(inArray(s.legacyHours.memberId, memberIds)) : [],
    memberIds.length ? db.select().from(s.specialTime).where(inArray(s.specialTime.memberId, memberIds)) : [],
  ])
  const out = new Map<number, Map<number, AreaAccount>>()
  const totals = new Map<number, HoursTotals>()
  for (const id of memberIds) {
    const r = accountWith(C, {
      areas: master.areas,
      legacy: legacy.filter(l => l.memberId === id).map(l => ({ areaId: l.areaId, hours: l.hours })),
      participations: parts.filter(p => p.memberId === id).map(p => ({ areaId: p.areaId, credit: p.credit, held: p.held })),
      specials: specials.filter(x => x.memberId === id).map(x => ({ kind: x.kind, areaId: x.areaId, hours: x.hours })),
      trainings: trains.filter(t => t.memberId === id).map(t => ({ areaId: t.areaId, hours: t.hours })),
    })
    out.set(id, r.account)
    totals.set(id, r.totals)
  }
  return { master, accounts: out, totals, calc: C }
}

/** Stundennachweis für das Dossier (DO-08, ZR-01 bis ZR-03) */
export async function memberHours(db: Db, memberId: number, opts: { seeSpecialBy?: boolean, calc?: CalcRules } = {}) {
  const [master, C] = await Promise.all([loadMaster(db), calcOr(db, opts.calc)])
  const [parts, trains, legacy, specials] = await Promise.all([
    participationsOf(db, [memberId], C),
    trainingsOf(db, [memberId], C),
    db.select().from(s.legacyHours).where(eq(s.legacyHours.memberId, memberId)),
    db.select({ id: s.specialTime.id, at: s.specialTime.at, kind: s.specialTime.kind, areaId: s.specialTime.areaId, hours: s.specialTime.hours, reason: s.specialTime.reason, by: s.member.callsign })
      .from(s.specialTime).leftJoin(s.member, eq(s.member.id, s.specialTime.byId)).where(eq(s.specialTime.memberId, memberId)).orderBy(asc(s.specialTime.at)),
  ])
  const { account: acc, totals } = accountWith(C, {
    areas: master.areas,
    legacy: legacy.map(l => ({ areaId: l.areaId, hours: l.hours })),
    participations: parts.map(p => ({ areaId: p.areaId, credit: p.credit, held: p.held })),
    specials: specials.map(x => ({ kind: x.kind, areaId: x.areaId, hours: x.hours })),
    trainings: trains.map(t => ({ areaId: t.areaId, hours: t.hours })),
  })
  const areas = master.areas.map((a) => {
    const h = acc.get(a.id) ?? { operation: 0, training: 0, held: 0 }
    const mine = parts.filter(p => p.areaId === a.id)
    const roles = [...new Set(mine.map(p => p.role))].map((role) => {
      const list = mine.filter(p => p.role === role).sort((x, y) => y.date.localeCompare(x.date))
      return {
        role,
        count: list.length,
        hours: Math.round(list.reduce((x, p) => x + p.credit, 0) * 100) / 100,
        missions: list.map(p => ({ operationId: p.operationId, date: p.date, title: p.title, hours: p.credit, held: p.held, pct: p.pct })),
      }
    }).sort((x, y) => y.count - x.count || x.role.localeCompare(y.role, 'de'))
    const trs = trains.filter(t => t.areaId === a.id).map(t => ({ id: t.id, title: t.title, kind: t.kind, by: t.by, hours: t.hours, operationId: t.operationId }))
    for (const x of specials.filter(y => y.kind === 'training' && y.areaId === a.id)) trs.push({ id: -x.id, title: x.reason, kind: 'special' as never, by: x.by ?? '', hours: x.hours, operationId: null })
    return {
      id: a.id,
      code: a.code,
      name: a.name,
      color: a.color,
      operation: h.operation,
      training: h.training,
      held: h.held,
      legacy: legacy.find(l => l.areaId === a.id)?.hours ?? 0,
      missions: mine.length,
      roles,
      trainings: trs,
    }
  })
  /* Besuchte Ausbildungen: je Ausbildung einmal, auch wenn sie Zeit in mehreren Bereichen bucht. Manöver-Zeit ('extra')
     und Ausbilder-Buchungen ('trainer') zählen nicht als besucht. */
  const visitedMap = new Map<string, { title: string, areaIds: number[], by: string }>()
  for (const t of trains.filter(x => x.kind === 'training')) {
    const key = t.operationId != null ? `op:${t.operationId}` : `t:${t.title}|${t.date ?? ''}|${t.by}`
    const v = visitedMap.get(key)
    if (!v) visitedMap.set(key, { title: t.title, areaIds: [t.areaId], by: t.by })
    else if (!v.areaIds.includes(t.areaId)) v.areaIds.push(t.areaId)
  }
  const visited = [...visitedMap.values()]
  return {
    areas,
    totals: {
      /* Einsatzzeit ohne Weitergabe gezählt: jede Stunde einmal (die Bereichssummen enthalten weitergegebene Stunden mehrfach) */
      ...totals,
      operations: parts.length,
      trainings: visited.length,
    },
    held: parts.filter(p => p.held).map(p => ({ operationId: p.operationId, title: p.title, hours: p.credit, until: p.until })),
    visited: visited.map(t => ({ title: t.title, area: t.areaIds.map(id => master.areas.find(a => a.id === id)?.name ?? '').filter(Boolean).join(', '), by: t.by })),
    specials: specials.map(x => ({ id: x.id, at: x.at, kind: x.kind, area: master.areas.find(a => a.id === x.areaId)?.code ?? '', hours: x.hours, reason: x.reason, by: opts.seeSpecialBy === false ? '' : (x.by ?? '') })),
  }
}

/* ------------------------------------------------------------------ Verwaltung: besondere Zeit, Stichtag (DO-18, ZR-12) */

export async function addSpecialTime(db: Db, actor: Actor, memberId: number, input: { kind: 'operation' | 'training', areaId: number, hours: number, reason: string }) {
  const reason = input.reason.trim()
  if (!reason) throw new ServiceError('Bitte einen Grund angeben.', 400)
  if (!input.hours || !Number.isFinite(input.hours) || Math.abs(input.hours) > 9999) throw new ServiceError('Bitte Stunden angeben, z. B. +4 oder -2,5.', 400)
  const [a] = await db.select({ id: s.area.id, code: s.area.code }).from(s.area).where(eq(s.area.id, input.areaId))
  if (!a) throw new ServiceError('Unbekannter Bereich.', 400)
  const [m] = await db.select({ id: s.member.id }).from(s.member).where(eq(s.member.id, memberId))
  if (!m) throw new ServiceError('Mitglied nicht gefunden.', 404)
  const hours = Math.round(input.hours * 100) / 100
  await db.insert(s.specialTime).values({ memberId, kind: input.kind, areaId: a.id, hours, reason: reason.slice(0, 512), byId: actor.id })
  await db.insert(s.recordEntry).values({ memberId, date: new Date().toISOString().slice(0, 10), kind: 'KORREKTUR', text: `Besondere Zeit (${input.kind === 'operation' ? 'Einsatzzeit' : 'Ausbildungszeit'}) ${a.code}: ${hours > 0 ? '+' : ''}${fmtHours(hours)} – ${reason.slice(0, 400)}`, byId: actor.id, byName: actor.callsign })
  await db.insert(s.auditLog).values({ actorId: actor.id, action: 'member.hours.special', entity: 'member', entityId: String(memberId), data: { kind: input.kind, area: a.code, hours, reason } })
  await notifyPerson(db, 'person.specialTime', memberId, {
    stunden: `${hours > 0 ? '+' : ''}${fmtHours(hours)}`,
    art: input.kind === 'operation' ? 'Einsatzzeit' : 'Ausbildungszeit',
    bereich: a.code,
    grund: reason.slice(0, 400),
    von: actor.callsign,
  })
  return { text: `${hours > 0 ? '+' : ''}${fmtHours(hours)} ${input.kind === 'operation' ? 'Einsatzzeit' : 'Ausbildungszeit'} ${a.code}` }
}

export async function setPromotionDate(db: Db, actor: Actor, memberId: number, day: string) {
  if (!parseIsoDate(day)) throw new ServiceError('Bitte ein gültiges Datum angeben.', 400)
  const [m] = await db.select({ old: s.member.lastPromotionOn }).from(s.member).where(eq(s.member.id, memberId))
  if (!m) throw new ServiceError('Mitglied nicht gefunden.', 404)
  await db.update(s.member).set({ lastPromotionOn: day }).where(eq(s.member.id, memberId))
  await db.insert(s.auditLog).values({ actorId: actor.id, action: 'member.promotion_date', entity: 'member', entityId: String(memberId), data: { from: m.old, to: day } })
}

/* ------------------------------------------------------------------ 06.2 Bereiche & Stundenverteilung (AD-11, AD-25, AD-26) */

export async function areasAdmin(db: Db) {
  const master = await loadMaster(db)
  const [roleUse, slotUse, partUse, legacyUse, trainUse, specialUse] = await Promise.all([
    db.select({ id: s.role.areaId, n: sql<number>`count(*)`.mapWith(Number) }).from(s.role).groupBy(s.role.areaId),
    db.select({ id: s.slot.areaId, n: sql<number>`count(*)`.mapWith(Number) }).from(s.slot).groupBy(s.slot.areaId),
    db.select({ id: s.participation.areaId, n: sql<number>`count(distinct ${s.participation.memberId})`.mapWith(Number) }).from(s.participation).groupBy(s.participation.areaId),
    db.select({ id: s.legacyHours.areaId, n: sql<number>`count(*)`.mapWith(Number) }).from(s.legacyHours).groupBy(s.legacyHours.areaId),
    db.select({ id: s.trainingBooking.areaId, n: sql<number>`count(*)`.mapWith(Number) }).from(s.trainingBooking).groupBy(s.trainingBooking.areaId),
    db.select({ id: s.specialTime.areaId, n: sql<number>`count(*)`.mapWith(Number) }).from(s.specialTime).groupBy(s.specialTime.areaId),
  ])
  const n = (list: { id: number | null, n: number }[], id: number) => list.find(x => x.id === id)?.n ?? 0
  return {
    trainerFactor: await trainerFactor(db),
    promotionAreaIds: master.promotionAreaIds,
    areas: master.areas.map((a) => {
      const roles = n(roleUse, a.id)
      const slots = n(slotUse, a.id)
      const members = n(partUse, a.id)
      const other = n(legacyUse, a.id) + n(trainUse, a.id) + n(specialUse, a.id)
      const asTarget = master.areas.filter(b => b.id !== a.id && b.transfers.some(t => t.toAreaId === a.id)).length
      const parts = [
        roles ? `${roles} ${roles === 1 ? 'Rolle' : 'Rollen'}` : '',
        slots ? `${slots} Slots` : '',
        members ? `${members} Mitgl. mit Einsätzen` : '',
        other ? `${other} Buchungen` : '',
        asTarget ? `Ziel von ${asTarget} ${asTarget === 1 ? 'Regel' : 'Regeln'}` : '',
      ].filter(Boolean)
      return { id: a.id, code: a.code, name: a.name, color: a.color, transfers: a.transfers, usage: parts.join(' · ') || 'ungenutzt', free: !parts.length }
    }),
  }
}

/**
 * Speichert Bereiche und Weitergaben. Gelöscht wird nur, was in `removed` steht (nicht, was fehlt), damit ein
 * gleichzeitig angelegter Bereich nicht verloren geht; Weitergaben der genannten Bereiche werden ersetzt.
 */
export async function saveAreas(db: Database, actor: Actor, input: { trainerFactor: number, areas: AreaDraft[], removed?: number[] }) {
  const issues = areaIssues(input.areas)
  if (issues.length) throw new ServiceError(issues.join(' '), 400)
  if (!(input.trainerFactor >= 0 && input.trainerFactor <= 2)) throw new ServiceError('Bitte einen Ausbilder-Faktor zwischen 0 und 2 angeben, z. B. 0,5.', 400)
  return db.transaction(async (tx: Tx) => {
    const cur = await areasAdmin(tx)
    /* Zuordnung der Beförderungsbereiche vor dem Speichern festhalten: Ein neues Kürzel (z. B. KI → KInf) ändert sie nicht */
    const pin = promotionAreas(cur.areas, cur.promotionAreaIds)
    await tx.insert(s.setting).values({ key: PROMOTION_AREAS_SETTING, value: pin, updatedById: actor.id }).onDuplicateKeyUpdate({ set: { value: pin, updatedById: actor.id } })
    const removed = [...new Set(input.removed ?? [])].filter(id => !input.areas.some(a => a.id === id))
    for (const id of removed) {
      const a = cur.areas.find(x => x.id === id)
      if (!a) continue
      if (!a.free) throw new ServiceError(`Bereich ${a.code} ist in Benutzung (${a.usage}) und kann nicht gelöscht werden.`, 409)
    }
    if (removed.length) {
      // Regeln mit Bedingung auf diese Bereiche oder ihre Meilensteine ganz entfernen (sonst würden sie lockerer)
      await dropRulesUsing(tx, { areaIds: removed })
      await tx.delete(s.area).where(inArray(s.area.id, removed))
    }
    const idOf = new Map<number, number>()
    for (const [i, a] of input.areas.entries()) {
      const values = { code: a.code.trim().slice(0, 16), name: a.name.trim().slice(0, 64), color: /^#[0-9a-f]{6}$/i.test(a.color) ? a.color : '#9AA3B2', sort: i }
      if (a.id != null) {
        if (!cur.areas.some(x => x.id === a.id)) throw new ServiceError('Unbekannter Bereich.', 400)
        await tx.update(s.area).set(values).where(eq(s.area.id, a.id))
        idOf.set(a.id, a.id)
      }
      else {
        // Neuer Bereich; Weitergaben verweisen auf ihn mit -(Position + 1)
        const [res] = await tx.insert(s.area).values(values)
        idOf.set(-(i + 1), (res as { insertId: number }).insertId)
      }
    }
    const named = [...idOf.values()]
    if (named.length) await tx.delete(s.areaTransfer).where(inArray(s.areaTransfer.fromAreaId, named))
    const rows = input.areas.flatMap((a, i) => {
      const from = a.id ?? idOf.get(-(i + 1))!
      return a.transfers.map(t => ({ fromAreaId: from, toAreaId: t.toAreaId < 0 ? idOf.get(t.toAreaId)! : t.toAreaId, factor: Math.round(t.factor * 1000) / 1000 }))
    }).filter(r => r.toAreaId && r.toAreaId !== r.fromAreaId)
    if (rows.length) await tx.insert(s.areaTransfer).values(rows)
    const f = trainerFactorOf(input.trainerFactor)
    await tx.insert(s.setting).values({ key: 'trainerFactor', value: f, updatedById: actor.id }).onDuplicateKeyUpdate({ set: { value: f, updatedById: actor.id } })
    await tx.insert(s.auditLog).values({ actorId: actor.id, action: 'areas.save', entity: 'area', data: { areas: input.areas.length, trainerFactor: f } })
  })
}
