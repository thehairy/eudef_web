/**
 * Testdaten für personnel.spec.ts (Phase 7): Sanktionsmatrix mit eigenem Vergehen „E2E-Vergehen“ (Codes „E2…“),
 * Laufbahn „E2E-Stab“ für die Wechselregel, eine vergangene Mission für den AAR und ein Beförderungsvorschlag.
 * Kommandeur ist Hauptzeus, Musketier und Kanonier sind geslottet. Nur erfundene Namen.
 */
import { and, eq, like, schema as s, type Database, type StoredGroup } from '@eudef/db'
import { takeSlot } from '../../../server/lib/mission-actions.ts'
import { createMission } from '../../../server/lib/mission-create.ts'
import { callsignOf, type PersonKey } from './fixtures.ts'

export const E2E_OFFENSE = 'E2E-Vergehen'
export const E2E_STAFF = 'E2E-Stab'

async function id(q: Promise<[{ insertId: number }, unknown]>) {
  return (await q)[0].insertId
}

async function memberId(db: Database, key: PersonKey, variant: 1 | 2) {
  const [m] = await db.select({ id: s.member.id }).from(s.member).where(eq(s.member.callsign, callsignOf(key, variant)))
  if (!m) throw new Error(`Testperson ${key} fehlt – erst zurücksetzen`)
  return m.id
}

/** Matrix-Stammdaten und Laufbahn (wiederholbar); Wechselregel der Laufbahn wird geleert */
export async function seedPersonnelBase(db: Database) {
  const one = async <T extends { id: number }>(rows: Promise<T[]>, create: () => Promise<number>) => (await rows)[0]?.id ?? create()
  const level = await one(db.select({ id: s.sanctionLevel.id }).from(s.sanctionLevel).where(eq(s.sanctionLevel.key, 'e2e-k')), () => id(db.insert(s.sanctionLevel).values({ key: 'e2e-k', name: 'E2E-Führung', level: 4 })))
  const vw = await one(db.select({ id: s.penalty.id }).from(s.penalty).where(eq(s.penalty.code, 'E2VW')), () => id(db.insert(s.penalty).values({ code: 'E2VW', name: 'E2E-Verwarnung', effect: 'none', sort: 98 })))
  const e1 = await one(db.select({ id: s.penalty.id }).from(s.penalty).where(eq(s.penalty.code, 'E2E1')), () => id(db.insert(s.penalty).values({ code: 'E2E1', name: 'E2E-Abzug', effect: 'hE', sort: 99 })))
  const offense = await one(db.select({ id: s.offense.id }).from(s.offense).where(eq(s.offense.key, 'e2e')), async () => {
    const o = await id(db.insert(s.offense).values({ key: 'e2e', name: E2E_OFFENSE, sort: 98 }))
    await db.insert(s.offenseStage).values({ offenseId: o, stage: 1, levelId: level, minText: 'E2E-Verwarnung', maxText: 'E2E-Abzug' })
    await db.insert(s.offenseStagePenalty).values([{ offenseId: o, stage: 1, penaltyId: vw }, { offenseId: o, stage: 1, penaltyId: e1 }])
    return o
  })
  const staff = await one(db.select({ id: s.career.id }).from(s.career).where(eq(s.career.name, E2E_STAFF)), () => id(db.insert(s.career).values({ name: E2E_STAFF, sort: 99 })))
  await db.delete(s.careerRule).where(eq(s.careerRule.careerId, staff))
  return { offense, staff }
}

/** Mission „E2E-PERS-{name} {variant}“ gestern 19:00–22:00 (Berlin), Kommandeur Hauptzeus, Musketier und Kanonier geslottet */
export async function seedPersonnelMission(db: Database, variant: 1 | 2, name: string) {
  const title = `E2E-PERS-${name} ${variant}`
  await db.delete(s.operation).where(like(s.operation.title, `E2E-PERS-% ${variant}`))
  await db.delete(s.mission).where(like(s.mission.title, `E2E-PERS-% ${variant}`))
  const ids = {
    commander: await memberId(db, 'commander', variant),
    musketeer: await memberId(db, 'musketeer', variant),
    gunner: await memberId(db, 'gunner', variant),
  }
  const [role] = await db.select({ id: s.role.id, areaId: s.role.areaId }).from(s.role).where(eq(s.role.slug, 'e2e-schuetze'))
  const [hz] = await db.select({ id: s.role.id }).from(s.role).where(eq(s.role.slug, 'e2e-hauptzeus'))
  const slot = (roleId: number): StoredGroup['slots'][number] => ({ roleId, areaId: role!.areaId, condition: null, squadKey: '', fixedMemberId: null, buddyTeam: null, note: '', dlcIds: [] })
  const groups: StoredGroup[] = [
    { key: 'zeus', name: 'Zeus', kind: 'fuehrung', side: '', mode: 'on', isOpen: false, note: '', squads: [], slots: [slot(hz!.id)] },
    { key: 'alpha', name: 'Alpha', kind: 'gruppe', side: 'BLUFOR', mode: 'on', isOpen: false, note: '', squads: [], slots: [slot(role!.id), slot(role!.id)] },
  ]
  for (const m of [ids.musketeer, ids.gunner]) {
    await db.insert(s.unlock).values({ memberId: m, roleId: role!.id, level: 'X' }).onDuplicateKeyUpdate({ set: { level: 'X' } })
  }
  const date = new Date(Date.now() + 20 * 864e5).toISOString().slice(0, 10)
  const commander = { id: ids.commander, callsign: callsignOf('commander', variant), permissions: ['mission.create', 'mission.training', 'mission.drill'] }
  const r = await createMission(db, commander, {
    type: 'main_event', title, date, start: '19:00', end: '22:00', mapId: null, mapName: 'E2E-Insel', loadoutId: null, dlcIds: [],
    zeusIds: [ids.commander], builderId: ids.commander, teamSetId: null, groups, limitsOverridden: false,
  })
  await takeSlot(db, { id: ids.musketeer, callsign: '', permissions: [] }, r.id, 'alpha:0')
  await takeSlot(db, { id: ids.gunner, callsign: '', permissions: [] }, r.id, 'alpha:1')
  const y = new Date(Date.now() - 864e5).toISOString().slice(0, 10)
  const off = new Date(`${y}T12:00:00Z`).toLocaleString('en-US', { timeZone: 'Europe/Berlin', hour: '2-digit', hourCycle: 'h23' }) === '13' ? 1 : 2
  const endsAt = new Date(`${y}T${String(22 - off).padStart(2, '0')}:00:00Z`)
  // Beendet (closedAt): erst dann öffnet der AAR
  await db.update(s.mission).set({ startsAt: new Date(`${y}T${String(19 - off).padStart(2, '0')}:00:00Z`), endsAt, closedAt: endsAt }).where(eq(s.mission.id, r.id))
  return { id: r.id, title, ids }
}

/** Vergangener Einsatz mit offenem Beförderungsvorschlag für den Kanonier (→ E2E-Hauptmann) */
export async function seedPromotionRequest(db: Database, variant: 1 | 2) {
  const title = `E2E-PERS-Vorschlag ${variant}`
  await db.delete(s.operation).where(eq(s.operation.title, title))
  const gunner = await memberId(db, 'gunner', variant)
  const commander = await memberId(db, 'commander', variant)
  const [cur] = await db.select({ rankId: s.member.rankId }).from(s.member).where(eq(s.member.id, gunner))
  const [captain] = await db.select({ id: s.rank.id }).from(s.rank).innerJoin(s.rankTrack, eq(s.rankTrack.id, s.rank.trackId))
    .where(and(eq(s.rankTrack.code, 'E2E'), eq(s.rank.name, 'E2E-Hauptmann')))
  const date = new Date(Date.now() - 2 * 864e5).toISOString().slice(0, 10)
  const operationId = await id(db.insert(s.operation).values({ type: 'main_event', title, date }))
  await db.insert(s.promotionRequest).values({ operationId, memberId: gunner, fromRankId: cur!.rankId, toRankId: captain!.id, proposedById: commander })
  return { operationId, title }
}

/** Drei Hauptevents hintereinander unentschuldigt gefehlt (Kanonier) für den Hinweis auf dem Dashboard */
export async function seedAbsenceStreak(db: Database, variant: 1 | 2) {
  await db.delete(s.operation).where(like(s.operation.title, `E2E-PERS-Fehlen % ${variant}`))
  const gunner = await memberId(db, 'gunner', variant)
  const [role] = await db.select({ id: s.role.id }).from(s.role).where(eq(s.role.slug, 'e2e-schuetze'))
  // Nach allen anderen Einsätzen der Testperson (heute, vor wenigen Stunden), damit die Serie nicht unterbrochen ist
  for (const n of [1, 2, 3]) {
    const startsAt = new Date(Date.now() - (4 - n) * 36e5)
    const date = startsAt.toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' })
    const operationId = await id(db.insert(s.operation).values({ type: 'main_event', title: `E2E-PERS-Fehlen ${n} ${variant}`, date, startsAt }))
    const aarId = await id(db.insert(s.aar).values({ operationId, status: 'final' }))
    await db.insert(s.absence).values({ aarId, memberId: gunner, status: 'unexcused', roleId: role!.id, kind: 'slot' })
  }
}
