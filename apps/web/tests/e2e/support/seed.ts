/**
 * Erfundene Testdaten für die Browser-Tests (Präfix „E2E“). Wiederholbar: räumt vorher auf.
 * Nie gegen eine Datenbank mit echten Daten laufen lassen, die man behalten will.
 */
import { and, createDb, eq, inArray, like, loadStoredModset, or, saveSlotList, saveStoredModset, schema as s, type Database, type StoredModset } from '@eudef/db'
import { callsignOf, discordIdOf, PEOPLE, type PersonKey } from './fixtures.ts'
import { seedPersonnelBase } from './personnel-seed.ts'

export function openDb(url: string) {
  return createDb({ url, connectionLimit: 2 })
}

async function id(q: Promise<[{ insertId: number }, unknown]>) {
  return (await q)[0].insertId
}

export async function upsertBase(db: Database) {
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
  await db.delete(s.interviewRequest).where(eq(s.interviewRequest.discordId, discordId))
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
    dischargedById: null,
    lastPromotionOn: null,
    isSuperuser: !!person.superuser,
    orgUnitId: null,
    mentorId: null,
  }
  let memberId = existing?.id
  if (memberId) await db.update(s.member).set(values).where(eq(s.member.id, memberId))
  else memberId = await id(db.insert(s.member).values(values))
  await db.delete(s.portalWish).where(eq(s.portalWish.memberId, memberId))
  await db.delete(s.featureTester).where(eq(s.featureTester.memberId, memberId))
  await db.delete(s.memberPost).where(eq(s.memberPost.memberId, memberId))
  await db.delete(s.externalIdentity).where(and(eq(s.externalIdentity.memberId, memberId), inArray(s.externalIdentity.provider, ['teamspeak', 'steam'])))
  await db.delete(s.tsVerification).where(eq(s.tsVerification.memberId, memberId))
  await db.insert(s.memberPost).values({ memberId, postId: base.post })
  await db.delete(s.loginLog).where(eq(s.loginLog.memberId, memberId))
  await db.delete(s.accountSetting).where(eq(s.accountSetting.memberId, memberId))
  await db.delete(s.recordEntry).where(eq(s.recordEntry.memberId, memberId))
  // AAR Schritt 7: Anwärter-Bewertungen
  await db.delete(s.candidateReview).where(or(eq(s.candidateReview.candidateId, memberId), eq(s.candidateReview.reviewerId, memberId)))
  await db.delete(s.candidateVerdict).where(eq(s.candidateVerdict.candidateId, memberId))
  // Phase 7: Korrekturen, Beförderungen, Sanktionen
  await db.delete(s.recordFix).where(eq(s.recordFix.memberId, memberId))
  await db.delete(s.promotionPlan).where(eq(s.promotionPlan.memberId, memberId))
  await db.delete(s.promotionRequest).where(eq(s.promotionRequest.memberId, memberId))
  await db.delete(s.offenseRecord).where(eq(s.offenseRecord.memberId, memberId))
  await db.delete(s.sanctionManual).where(eq(s.sanctionManual.memberId, memberId))
  await db.delete(s.sanctionReset).where(eq(s.sanctionReset.memberId, memberId))
  await db.delete(s.rankLock).where(eq(s.rankLock.memberId, memberId))
  await db.delete(s.leave).where(eq(s.leave.memberId, memberId))
  await db.delete(s.note).where(eq(s.note.memberId, memberId))
  await db.delete(s.unlock).where(eq(s.unlock.memberId, memberId))
  await db.delete(s.unlockGrant).where(eq(s.unlockGrant.memberId, memberId))
  await db.delete(s.memberMilestone).where(eq(s.memberMilestone.memberId, memberId))
  await db.delete(s.permissionGrant).where(eq(s.permissionGrant.memberId, memberId))
  // Phase 8: Löschaufträge
  await db.delete(s.deletionRequest).where(eq(s.deletionRequest.memberId, memberId))
  // Gesprächstermine
  await db.delete(s.interviewAvailability).where(eq(s.interviewAvailability.memberId, memberId))
  await db.delete(s.interviewBlock).where(eq(s.interviewBlock.memberId, memberId))
  // Missionsentwürfe
  await db.delete(s.missionDraft).where(eq(s.missionDraft.memberId, memberId))
  for (const key of person.permissions ?? []) {
    const [perm] = await db.select({ id: s.permission.id }).from(s.permission).where(eq(s.permission.key, key))
    const permissionId = perm?.id ?? await id(db.insert(s.permission).values({ key, name: key, area: 'E2E' }))
    await db.insert(s.permissionGrant).values({ permissionId, memberId })
  }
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
export const E2E_MAP = 'E2E-Karte'
export const E2E_TEAM_SET = 'E2E-Vorlage'

/** Phase 5: Karte, Hauptzeus-Rolle und eine Team-Vorlage (Zeus + Alpha) für den Missions-Assistenten */
async function seedMissionBase(db: Database, base: { area: number, role: number }) {
  const [map] = await db.select({ id: s.catalogMap.id }).from(s.catalogMap).where(eq(s.catalogMap.name, E2E_MAP))
  if (!map) await db.insert(s.catalogMap).values({ name: E2E_MAP, biome: 'insel', sort: 999 })
  const [hz] = await db.select({ id: s.role.id }).from(s.role).where(eq(s.role.slug, 'e2e-hauptzeus'))
  const zeusRole = hz?.id ?? await id(db.insert(s.role).values({ name: 'E2E-Hauptzeus', slug: 'e2e-hauptzeus', areaId: base.area }))
  await db.delete(s.teamSet).where(eq(s.teamSet.name, E2E_TEAM_SET))
  const setId = await id(db.insert(s.teamSet).values({ name: E2E_TEAM_SET, sort: 999 }))
  const slot = (roleId: number) => ({ roleId, areaId: base.area, condition: null, squadKey: '', fixedMemberId: null, buddyTeam: null, note: '', dlcIds: [] })
  await saveSlotList(db, { teamSetId: setId }, [
    { key: 'zeus', name: 'Zeus', kind: 'fuehrung', side: '', mode: 'on', isOpen: false, note: '', squads: [], slots: [slot(zeusRole)] },
    { key: 'alpha', name: 'Alpha', kind: 'gruppe', side: 'BLUFOR', mode: 'on', isOpen: false, note: '', squads: [], slots: [slot(base.role), slot(base.role)] },
  ])
}

/** Veröffentlichte Mission mit „Einsatzleiter“ als Hauptzeus und zwei freien Slots (für missions.spec.ts) */
export async function seedMission(db: Database, variant: 1 | 2) {
  const base = await upsertBase(db)
  const title = `E2E-Einsatz ${variant}`
  // nur die eigenen Titel (missions.spec.ts) – missions-flow.spec.ts läuft parallel mit „E2E-… {variant}“
  await db.delete(s.mission).where(inArray(s.mission.title, [title, `E2E-Mission ${variant}`]))
  const [leader] = await db.select({ id: s.member.id }).from(s.member).where(eq(s.member.callsign, callsignOf('leader', variant)))
  // Nach „E2E-Operation Teststurm“ (7 Tage), damit die Landingpage-Prüfung diese weiter sieht
  const start = new Date(Date.now() + 20 * 24 * 3600_000)
  const mission = await id(db.insert(s.mission).values({
    type: 'main_event',
    status: 'published',
    title,
    mapName: 'Tanoa',
    builderId: leader!.id,
    startsAt: start,
    endsAt: new Date(start.getTime() + 3 * 3600_000),
  }))
  await db.insert(s.missionZeus).values({ missionId: mission, memberId: leader!.id, position: 1 })
  const group = await id(db.insert(s.slotGroup).values({ missionId: mission, key: 'alpha', name: 'Alpha', kind: 'gruppe' }))
  for (const sort of [0, 1]) await db.insert(s.slot).values({ groupId: group, roleId: base.role, areaId: base.area, sort })
  return { id: mission, title }
}

export const E2E_LANDING_DLC = 'E2E-Wüste'

/** Erfundenes Modset für technik.spec.ts (Namen und IDs sind Platzhalter) */
export const E2E_MODSET: StoredModset = {
  version: 'v1.0.0',
  coreName: 'E2E Core',
  additionalName: 'E2E Additional',
  core: [{ name: 'E2E Kern Eins', workshopId: '900001' }, { name: 'E2E Kern Zwei', workshopId: '900002' }],
  dlcs: [
    { name: 'E2E DLC Nord', appId: '990001', compatId: '900101', compatName: 'E2E Compat Nord' },
    { name: 'E2E DLC Süd', appId: '990002', compatId: '900102', compatName: 'E2E Compat Süd' },
  ],
  groups: [
    { name: 'E2E Komfort', exactlyOne: false, options: [
      { name: 'E2E Option Karte', workshopId: '900201', description: 'Kontrastreiche Karte.', warning: '', defaultOn: false, deps: [{ name: 'E2E Abhängigkeit', workshopId: '900202' }] },
      { name: 'E2E Option ohne ID', workshopId: '', description: '', warning: '', defaultOn: false, deps: [] },
    ] },
    { name: 'E2E Inventar', exactlyOne: true, options: [{ name: 'E2E Inventar A', workshopId: '900301', description: '', warning: '', defaultOn: false, deps: [] }] },
  ],
}

/** Echte Modsets in einer lokalen Datenbank bleiben unangetastet; dann überspringt technik.spec.ts die Modset-Tests */
export async function seedModset(db: Database): Promise<boolean> {
  const cur = await loadStoredModset(db)
  if (cur && !cur.coreName.startsWith('E2E')) return false
  await db.transaction(async (tx) => {
    /* Archiv mit zurücksetzen, sonst kollidieren Versionen aus früheren Läufen mit den erwarteten */
    await tx.delete(s.modsetVersion)
    await saveStoredModset(tx, E2E_MODSET, { updatedOn: '2026-12-01', updatedById: null })
  })
  return true
}

export async function seedAll(db: Database) {
  const base = await upsertBase(db)
  await seedMissionBase(db, base)
  await seedPersonnelBase(db)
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
  // DLC-Hinweis auf der Landingpage-Kachel (LP-05)
  const [dlc] = await db.select({ id: s.catalogDlc.id }).from(s.catalogDlc).where(eq(s.catalogDlc.name, E2E_LANDING_DLC))
  const dlcId = dlc?.id ?? await id(db.insert(s.catalogDlc).values({ name: E2E_LANDING_DLC, sort: 998 }))
  await db.insert(s.missionDlc).values({ missionId: mission, dlcId })
  await seedModset(db)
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
