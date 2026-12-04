/**
 * Erfundene Testdaten für die Browser-Tests (Präfix „E2E“). Wiederholbar: räumt vorher auf.
 * Nie gegen eine Datenbank mit echten Daten laufen lassen, die man behalten will.
 */
import { and, createDb, eq, inArray, like, schema as s, type Database } from '@eudef/db'
import { callsignOf, discordIdOf, PEOPLE, type PersonKey } from './fixtures.ts'

export function openDb(url: string) {
  return createDb({ url, connectionLimit: 2 })
}

async function id(q: Promise<[{ insertId: number }, unknown]>) {
  return (await q)[0].insertId
}

async function upsertBase(db: Database) {
  const one = async <T extends { id: number }>(rows: Promise<T[]>, create: () => Promise<number>) => (await rows)[0]?.id ?? create()
  const career = await one(db.select({ id: s.career.id }).from(s.career).where(eq(s.career.name, 'E2E-Mannschaft')), () => id(db.insert(s.career).values({ name: 'E2E-Mannschaft' })))
  const track = await one(db.select({ id: s.rankTrack.id }).from(s.rankTrack).where(eq(s.rankTrack.code, 'E2E')), () => id(db.insert(s.rankTrack).values({ code: 'E2E', name: 'E2E-Tabelle', careerId: career })))
  const group = await one(db.select({ id: s.rankGroup.id }).from(s.rankGroup).where(eq(s.rankGroup.key, 'e2e')), () => id(db.insert(s.rankGroup).values({ key: 'e2e', name: 'E2E-Gruppe', color: '#888888' })))
  const rank = await one(db.select({ id: s.rank.id }).from(s.rank).where(and(eq(s.rank.trackId, track), eq(s.rank.name, 'E2E-Gefreiter'))), () => id(db.insert(s.rank).values({ trackId: track, groupId: group, name: 'E2E-Gefreiter' })))
  const post = await one(db.select({ id: s.post.id }).from(s.post).where(eq(s.post.name, 'E2E-V-Soldat')), () => id(db.insert(s.post).values({ name: 'E2E-V-Soldat' })))
  const area = await one(db.select({ id: s.area.id }).from(s.area).where(eq(s.area.code, 'E2E')), () => id(db.insert(s.area).values({ code: 'E2E', name: 'E2E-Bereich', color: '#888888' })))
  const role = await one(db.select({ id: s.role.id }).from(s.role).where(eq(s.role.slug, 'e2e-schuetze')), () => id(db.insert(s.role).values({ name: 'E2E-Schütze', slug: 'e2e-schuetze', areaId: area })))
  // Phase 4: feste Namen, die Aufnahme und Übernahme brauchen (Anwärter → Mannschaft, Rang Schütze)
  const candidate = await one(db.select({ id: s.career.id }).from(s.career).where(eq(s.career.name, 'Anwärter')), () => id(db.insert(s.career).values({ name: 'Anwärter' })))
  const main = await one(db.select({ id: s.career.id }).from(s.career).where(eq(s.career.name, 'Mannschaft')), () => id(db.insert(s.career).values({ name: 'Mannschaft' })))
  const mainTrack = await one(db.select({ id: s.rankTrack.id }).from(s.rankTrack).where(eq(s.rankTrack.careerId, main)), () => id(db.insert(s.rankTrack).values({ code: 'E2M', name: 'E2E-Mannschaften', careerId: main })))
  await one(db.select({ id: s.rank.id }).from(s.rank).where(and(eq(s.rank.trackId, mainTrack), eq(s.rank.name, 'Schütze'))), () => id(db.insert(s.rank).values({ trackId: mainTrack, groupId: group, name: 'Schütze' })))
  const captain = await one(db.select({ id: s.rank.id }).from(s.rank).where(and(eq(s.rank.trackId, track), eq(s.rank.name, 'E2E-Hauptmann'))), () => id(db.insert(s.rank).values({ trackId: track, groupId: group, name: 'E2E-Hauptmann', sort: 10 })))
  // Dienstposten mit Voraussetzung (Mindestrang), die Testpersonen nicht erfüllen
  const leadPost = await one(db.select({ id: s.post.id }).from(s.post).where(eq(s.post.name, 'E2E-Zugführer')), () => id(db.insert(s.post).values({ name: 'E2E-Zugführer', minRankId: captain })))
  await one(db.select({ id: s.orgUnit.id }).from(s.orgUnit).where(eq(s.orgUnit.kind, 'unassigned')), () => id(db.insert(s.orgUnit).values({ kind: 'unassigned', name: 'Ohne Zuordnung', sort: 99 })))
  await one(db.select({ id: s.orgDepartment.id }).from(s.orgDepartment).where(eq(s.orgDepartment.kind, 'oe')), () => id(db.insert(s.orgDepartment).values({ kind: 'oe', code: 'OE', staffCode: 'OE', name: 'Züge / OEs' })))
  await one(db.select({ id: s.onboardingStep.id }).from(s.onboardingStep).where(eq(s.onboardingStep.text, 'E2E-Techcheck')), () => id(db.insert(s.onboardingStep).values({ text: 'E2E-Techcheck' })))
  return { career, rank, post, area, role, candidate, main, leadPost }
}

/** Setzt eine Person auf ihren Ausgangszustand (vor jedem Test, der sie ändert) */
export async function resetPerson(db: Database, key: PersonKey, variant: 1 | 2) {
  const base = await upsertBase(db)
  const person = PEOPLE[key]
  const discordId = discordIdOf(key, variant)
  const callsign = callsignOf(key, variant)

  await db.delete(s.session).where(eq(s.session.discordId, discordId))
  await db.delete(s.discordClaim).where(eq(s.discordClaim.discordId, discordId))
  await db.delete(s.discordAccount).where(eq(s.discordAccount.discordId, discordId))
  await db.delete(s.externalIdentity).where(and(eq(s.externalIdentity.provider, 'discord'), eq(s.externalIdentity.externalId, discordId)))
  // Personen ohne Akte: eine evtl. alte Akte gleichen Namens entfernen
  const [existing] = await db.select({ id: s.member.id }).from(s.member).where(eq(s.member.callsign, callsign))
  if (!person.record) {
    if (existing) await db.delete(s.member).where(eq(s.member.id, existing.id))
    return { discordId, callsign, memberId: null }
  }
  const values = {
    callsign,
    careerId: base.career,
    rankId: base.rank,
    dischargedOn: person.discharged ? '2026-11-30' : null,
    dischargeReason: person.discharged ? 'Längere Inaktivität ohne Abmeldung' : null,
    isSuperuser: !!person.superuser,
    orgUnitId: null,
  }
  let memberId = existing?.id
  if (memberId) await db.update(s.member).set(values).where(eq(s.member.id, memberId))
  else memberId = await id(db.insert(s.member).values(values))
  await db.delete(s.memberPost).where(eq(s.memberPost.memberId, memberId))
  await db.insert(s.memberPost).values({ memberId, postId: base.post })
  await db.delete(s.loginLog).where(eq(s.loginLog.memberId, memberId))
  await db.delete(s.accountSetting).where(eq(s.accountSetting.memberId, memberId))
  await db.delete(s.recordEntry).where(eq(s.recordEntry.memberId, memberId))
  await db.delete(s.leave).where(eq(s.leave.memberId, memberId))
  await db.delete(s.note).where(eq(s.note.memberId, memberId))
  await db.delete(s.unlock).where(eq(s.unlock.memberId, memberId))
  await db.delete(s.permissionGrant).where(eq(s.permissionGrant.memberId, memberId))
  await db.delete(s.externalIdentity).where(eq(s.externalIdentity.memberId, memberId))
  await db.insert(s.externalIdentity).values({
    memberId,
    provider: 'discord',
    externalId: discordId,
    via: 'E2E',
    confirmedAt: person.record === 'confirmed' ? new Date() : null,
    displayName: person.record === 'confirmed' ? person.name : '',
  })
  return { discordId, callsign, memberId }
}

export const E2E_MISSION = 'E2E-Operation Teststurm'

export async function seedAll(db: Database) {
  const base = await upsertBase(db)
  const keys = Object.keys(PEOPLE) as PersonKey[]
  for (const variant of [1, 2] as const) {
    for (const key of keys) await resetPerson(db, key, variant)
  }
  // Eine veröffentlichte Mission für die Landingpage
  await db.delete(s.mission).where(like(s.mission.title, 'E2E-%'))
  const [active] = await db.select({ id: s.member.id }).from(s.member).where(eq(s.member.callsign, callsignOf('active', 1)))
  const start = new Date(Date.now() + 7 * 24 * 3600_000)
  const mission = await id(db.insert(s.mission).values({
    type: 'main_event',
    status: 'published',
    title: E2E_MISSION,
    mapName: 'Tanoa',
    builderId: active!.id,
    startsAt: start,
    endsAt: new Date(start.getTime() + 3 * 3600_000),
  }))
  await db.insert(s.missionZeus).values({ missionId: mission, memberId: active!.id, position: 1 })
  const group = await id(db.insert(s.slotGroup).values({ missionId: mission, key: 'alpha', name: 'Alpha', kind: 'gruppe' }))
  const slots = []
  for (const sort of [0, 1]) slots.push(await id(db.insert(s.slot).values({ groupId: group, roleId: base.role, areaId: base.area, sort })))
  await db.insert(s.slotAssignment).values({ missionId: mission, slotId: slots[0]!, memberId: active!.id })
}

/** Akten, die ein Test im Portal anlegt (Anwärter, Zuordnungen), vor dem Test entfernen */
export async function removeMembers(db: Database, callsigns: string[]) {
  const rows = await db.select({ id: s.member.id }).from(s.member).where(inArray(s.member.callsign, callsigns))
  if (!rows.length) return
  const ids = rows.map(r => r.id)
  await db.delete(s.permissionGrant).where(inArray(s.permissionGrant.memberId, ids))
  await db.delete(s.member).where(inArray(s.member.id, ids))
}

export async function cleanupMissions(db: Database) {
  const rows = await db.select({ id: s.mission.id }).from(s.mission).where(like(s.mission.title, 'E2E-%'))
  if (rows.length) await db.delete(s.mission).where(inArray(s.mission.id, rows.map(r => r.id)))
}
