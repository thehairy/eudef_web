/**
 * Missionen lesen (02 Missionen): Stammdaten für das Slotting (Rollen, Bereiche, bedingte Freigaben, Begrenzungen)
 * und der vollständige Zustand einer Mission (Slotliste, Belegung, Rückmeldungen, Genehmigung).
 * Ohne Nitro-Abhängigkeiten, damit Vitest es gegen MySQL prüfen kann.
 */
import { asc, desc, eq, inArray, loadSlotList, schema as s, type StoredGroup } from '@eudef/db'
import {
  type ApprovalContext, approvalIssues, type AreaInfo, type Assignment, berlinDate, deriveUnlock, type GroupDef, isOnLeave, limitsAdvisory,
  pendingState, type PendingState, type SignupStatus, type SlotLimit, slotKey, Slotting, type UnlockCode, type UnlockContext,
  parseLevels, type RuleCondition, type UnlockRule, upsPassed,
} from '@eudef/domain'
import type { Db } from './people.ts'
import { sanctionAdjusters } from './sanctions.ts'
import { loadRotation } from './slot-rotation.ts'

/* ------------------------------------------------------------------ Stammdaten */

export interface RoleInfo {
  id: number
  name: string
  /** Schlüssel aus dem ursprünglichen Namen; bleibt beim Umbenennen gleich */
  slug: string
  areaId: number
  hint: string
  baseUnlock: boolean
  /** Für alle gesperrt: nur eigene Freigaben (Ausnahmen) öffnen die Rolle */
  lockedAll: boolean
  disabled: boolean
  sort: number
}

export interface AreaRow extends AreaInfo {
  name: string
  color: string
}

export interface MissionMaster {
  roles: Map<number, RoleInfo>
  roleList: RoleInfo[]
  areas: AreaRow[]
  rules: UnlockRule[]
  limits: SlotLimit[]
  dlcs: Map<number, string>
  baseRoleIds: Set<number>
  /** Für alle gesperrte Rollen (ohne eigene Freigabe verboten) */
  lockedRoleIds: Set<number>
  /** Führungsrollen (Führungsebene oder Fachführung), z. B. für Ausnahmen der Slot-Rotation */
  leadRoleIds: Set<number>
  roleName: (id: number) => string
  /** Rangname für Regeltexte; gleichnamige Ränge verschiedener Rangtabellen mit Tabelle in Klammern */
  rankName: (id: number) => string
  /** Name und Schlüssel, für Erkennungen wie „Hauptzeus“ oder „Führer“, die auch nach dem Umbenennen greifen sollen */
  roleMatch: (id: number, re: RegExp) => boolean
  areaName: (id: number) => string
  /** Festgehaltene Bereiche der Beförderungsvoraussetzungen (Setting promotionAreas), sonst null */
  promotionAreaIds: Partial<Record<'ki' | 'lead' | 'platoonLead' | 'missionSupport', number | null>> | null
}

export async function loadMaster(db: Db): Promise<MissionMaster> {
  const [roles, areas, transfers, rules, targets, ruleRanks, ruleConds, ranks, limits, limitRoles, dlcs, pinned] = await Promise.all([
    db.select().from(s.role).orderBy(asc(s.role.sort), asc(s.role.name)),
    db.select().from(s.area).orderBy(asc(s.area.sort)),
    db.select().from(s.areaTransfer),
    db.select().from(s.unlockRule).orderBy(asc(s.unlockRule.sort)),
    db.select().from(s.unlockRuleTarget),
    db.select().from(s.unlockRuleRank),
    db.select().from(s.unlockRuleCondition).orderBy(asc(s.unlockRuleCondition.sort), asc(s.unlockRuleCondition.id)),
    db.select({ id: s.rank.id, name: s.rank.name, track: s.rankTrack.name }).from(s.rank).innerJoin(s.rankTrack, eq(s.rankTrack.id, s.rank.trackId)),
    db.select().from(s.slotLimit).orderBy(asc(s.slotLimit.sort)),
    db.select().from(s.slotLimitRole),
    db.select().from(s.catalogDlc).orderBy(asc(s.catalogDlc.sort)),
    db.select({ value: s.setting.value }).from(s.setting).where(eq(s.setting.key, 'promotionAreas')),
  ])
  const roleList: RoleInfo[] = roles.map(r => ({ id: r.id, name: r.name, slug: r.slug, areaId: r.areaId, hint: r.hint, baseUnlock: r.baseUnlock, lockedAll: r.lockedAll, disabled: r.disabled, sort: r.sort }))
  const roleMap = new Map(roleList.map(r => [r.id, r]))
  const areaRows: AreaRow[] = areas.map(a => ({
    id: a.id,
    code: a.code,
    name: a.name,
    color: a.color,
    transfers: transfers.filter(t => t.fromAreaId === a.id).map(t => ({ toAreaId: t.toAreaId, factor: Number(t.factor) })),
  }))
  const areaMap = new Map(areaRows.map(a => [a.id, a]))
  return {
    roles: roleMap,
    roleList,
    areas: areaRows,
    rules: toUnlockRules(rules, targets, ruleRanks, ruleConds),
    limits: limits.map(l => ({ id: l.id, scope: l.scope, perRole: l.perRole, min: l.min, max: l.max, note: l.note, roleIds: limitRoles.filter(x => x.limitId === l.id).map(x => x.roleId) })),
    dlcs: new Map(dlcs.map(d => [d.id, d.name])),
    baseRoleIds: new Set(roleList.filter(r => r.baseUnlock && !r.lockedAll && !r.disabled).map(r => r.id)),
    lockedRoleIds: new Set(roleList.filter(r => r.lockedAll).map(r => r.id)),
    leadRoleIds: new Set(roles.filter(r => r.leadLevel || r.leadAreaId).map(r => r.id)),
    roleName: id => roleMap.get(id)?.name ?? 'Unbekannte Rolle',
    rankName: rankLabeler(ranks),
    roleMatch: (id, re) => [roleMap.get(id)?.name, roleMap.get(id)?.slug].some(x => x !== undefined && re.test(x)),
    areaName: id => areaMap.get(id)?.code ?? '–',
    promotionAreaIds: pinned[0]?.value && typeof pinned[0].value === 'object' ? pinned[0].value as MissionMaster['promotionAreaIds'] : null,
  }
}

/** Regeln aus den Tabellen unlock_rule, unlock_rule_target und unlock_rule_rank (Reihenfolge wie `rules`) */
export function toUnlockRules(
  rules: (typeof s.unlockRule.$inferSelect)[],
  targets: (typeof s.unlockRuleTarget.$inferSelect)[],
  ranks: (typeof s.unlockRuleRank.$inferSelect)[],
  conds: (typeof s.unlockRuleCondition.$inferSelect)[] = [],
): UnlockRule[] {
  return rules.map(r => ({
    conditions: conds.filter(c => c.ruleId === r.id).map(toRuleCondition).filter(c => c !== null),
    id: r.id,
    ifRoleId: r.ifRoleId,
    ifLevels: r.ifRoleId === null ? [] : parseLevels(r.ifLevels),
    rankIds: ranks.filter(x => x.ruleId === r.id).map(x => x.rankId).sort((a, b) => a - b),
    rankMode: r.rankMode,
    thenLevel: r.thenLevel as UnlockCode,
    thenRoleIds: targets.filter(t => t.ruleId === r.id).map(t => t.roleId),
    ...(r.live && conds.some(c => c.ruleId === r.id) ? { live: true } : {}),
  }))
}

/** Bedingung aus unlock_rule_condition; unvollständige Zeilen (sollte es nicht geben) fallen weg */
export function toRuleCondition(c: Pick<typeof s.unlockRuleCondition.$inferSelect, 'kind' | 'roleId' | 'areaId' | 'milestoneId' | 'hours' | 'orBefore'> & Partial<Pick<typeof s.unlockRuleCondition.$inferSelect, 'lmsProjectId' | 'lmsKind' | 'lmsRef' | 'lmsName' | 'levels'>>): RuleCondition | null {
  const or = c.orBefore ? { or: true } : {}
  if (c.kind === 'role_unlock') {
    const levels = parseLevels(c.levels ?? '')
    return c.roleId == null || !levels.length ? null : { kind: 'roleUnlock', roleId: c.roleId, levels, ...or }
  }
  if (c.kind === 'lms') return c.lmsProjectId && c.lmsKind && c.lmsRef ? { kind: 'lms', projectId: c.lmsProjectId, item: c.lmsKind, ref: c.lmsRef, name: c.lmsName ?? c.lmsRef, ...or } : null
  if (c.kind === 'role_hours') return c.roleId == null ? null : { kind: 'roleHours', roleId: c.roleId, hours: Number(c.hours ?? 0), ...or }
  if (c.kind === 'milestone') return c.milestoneId == null ? null : { kind: 'milestone', milestoneId: c.milestoneId, ...or }
  if (c.kind === 'role_events') return c.roleId == null ? null : { kind: 'roleEvents', roleId: c.roleId, count: Math.round(Number(c.hours ?? 0)), ...or }
  if (c.kind === 'area_events') return c.areaId == null ? null : { kind: 'areaEvents', areaId: c.areaId, count: Math.round(Number(c.hours ?? 0)), ...or }
  return c.areaId == null ? null : { kind: 'areaHours', areaId: c.areaId, type: c.kind === 'area_training' ? 'training' : 'operation', hours: Number(c.hours ?? 0), ...or }
}

/** Rangname; ist er nicht eindeutig (z. B. „Hauptmann“ in zwei Rangtabellen), mit Rangtabelle in Klammern */
export function rankLabeler(ranks: { id: number, name: string, track: string }[]) {
  const count = new Map<string, number>()
  for (const r of ranks) count.set(r.name, (count.get(r.name) ?? 0) + 1)
  const label = new Map(ranks.map(r => [r.id, (count.get(r.name) ?? 0) > 1 ? `${r.name} (${r.track})` : r.name]))
  return (id: number) => label.get(id) ?? 'Unbekannter Rang'
}

/**
 * Wirksame Freigaben mehrerer Mitglieder (inkl. Grundfreigabe und bedingter Freigaben). Mit `at` (Missionsbeginn)
 * wirken Sanktionen: Rollensperre, Herabstufung, Uptiering-Sperre (SR-26, SA-04, SA-23).
 */
export async function loadUnlockCodes(db: Db, master: MissionMaster, memberIds: number[], opts: { at?: Date } = {}): Promise<(memberId: number, roleId: number) => UnlockCode> {
  const info = await loadUnlockInfo(db, master, memberIds, opts)
  return (memberId, roleId) => info(memberId, roleId).code
}

/** Herkunft einer wirksamen Freigabe: eigene Stufe, Grundfreigabe (Rolle für alle frei) oder bedingte Freigabe (Regel) */
export type UnlockSource = 'own' | 'base' | 'rule'

/** Wie loadUnlockCodes, zusätzlich mit der Herkunft der Stufe (Freigabe-Marke in der Slot-Kachel, WUN-72) */
export async function loadUnlockInfo(db: Db, master: MissionMaster, memberIds: number[], opts: { at?: Date } = {}): Promise<(memberId: number, roleId: number) => { code: UnlockCode, src: UnlockSource }> {
  const ids = [...new Set(memberIds)]
  const needRanks = master.rules.some(r => r.rankIds?.length)
  const [rows, adjust, rankRows] = await Promise.all([
    ids.length ? db.select().from(s.unlock).where(inArray(s.unlock.memberId, ids)) : [],
    opts.at && ids.length ? sanctionAdjusters(db, ids, opts.at, master) : new Map<number, (roleId: number, code: UnlockCode) => UnlockCode>(),
    needRanks && ids.length ? db.select({ id: s.member.id, rankId: s.member.rankId }).from(s.member).where(inArray(s.member.id, ids)) : [],
  ])
  const rankOf = new Map(rankRows.map(r => [r.id, r.rankId]))
  // Ausbildungsregeln „Regel“ (BUG-27) brauchen den Ausbildungsstand; nur laden, wenn es sie gibt
  const progress = await (await import('./training.ts')).liveRuleProgress(db, master.rules, ids)
  const own = new Map<number, Map<number, UnlockCode>>()
  for (const r of rows) {
    if (!own.has(r.memberId)) own.set(r.memberId, new Map())
    own.get(r.memberId)!.set(r.roleId, r.level as UnlockCode)
  }
  const cache = new Map<string, { code: UnlockCode, src: UnlockSource }>()
  return (memberId, roleId) => {
    const k = `${memberId}:${roleId}`
    let c = cache.get(k)
    if (!c) {
      const mine = own.get(memberId) ?? new Map<number, UnlockCode>()
      const ctx: UnlockContext = { own: mine, baseRoleIds: master.baseRoleIds, lockedRoleIds: master.lockedRoleIds, rules: master.rules, rankId: rankOf.get(memberId) ?? null, adjust: adjust.get(memberId), progress: progress?.get(memberId) }
      const d = deriveUnlock(ctx, roleId)
      c = { code: d.code, src: d.rule ? 'rule' : !mine.has(roleId) && d.code === 'X' ? 'base' : 'own' }
      cache.set(k, c)
    }
    return c
  }
}

export function approvalContext(master: MissionMaster): ApprovalContext {
  return { limits: master.limits, roleName: master.roleName, areaName: master.areaName, stdArea: id => master.roles.get(id)?.areaId ?? 0 }
}

/* ------------------------------------------------------------------ Mission */

export type MissionRow = typeof s.mission.$inferSelect

export interface AssignmentRow {
  key: string
  slotId: number
  memberId: number
  zeusConfirmed: boolean
  random: boolean
  /** Von jemand anderem eingeteilt (Zeus, fester Slot), nicht selbst eingetragen und nicht per Zufall */
  byOther: boolean
}

export interface MissionState {
  m: MissionRow
  groups: (GroupDef & StoredGroup)[]
  assignment: Assignment
  assignments: AssignmentRow[]
  /** Gäste (Nicht-Mitglieder) je Slot-Schlüssel: Name */
  guests: Record<string, string>
  slotIdOf: Map<string, number>
  keyOfSlot: Map<number, string>
  zeusIds: number[]
  ups: Date[]
  dlcIds: number[]
  signups: Map<number, { status: SignupStatus, comment: string }>
  /** Mitglieder im bestätigten Urlaub am Missionstag (MI-12) */
  onLeave: Set<number>
  approval: typeof s.missionApproval.$inferSelect | null
  /** Vergleichsgruppen der Team-Vorlage, aus der die Mission stammt */
  ref: GroupDef[] | null
}

export async function loadMissionState(db: Db, missionId: number): Promise<MissionState | null> {
  const [m] = await db.select().from(s.mission).where(eq(s.mission.id, missionId))
  if (!m) return null
  const [groups, assignments, guestRows, zeus, ups, dlcs, signups, approval] = await Promise.all([
    loadSlotList(db, { missionId }),
    db.select().from(s.slotAssignment).where(eq(s.slotAssignment.missionId, missionId)),
    db.select({ slotId: s.slotGuest.slotId, name: s.slotGuest.name }).from(s.slotGuest).where(eq(s.slotGuest.missionId, missionId)),
    db.select().from(s.missionZeus).where(eq(s.missionZeus.missionId, missionId)).orderBy(asc(s.missionZeus.position)),
    db.select().from(s.missionUptier).where(eq(s.missionUptier.missionId, missionId)).orderBy(asc(s.missionUptier.stage)),
    db.select().from(s.missionDlc).where(eq(s.missionDlc.missionId, missionId)),
    db.select().from(s.signup).where(eq(s.signup.missionId, missionId)),
    db.select().from(s.missionApproval).where(eq(s.missionApproval.missionId, missionId)),
  ])
  const ref = m.sourceTeamSetId ? await loadSlotList(db, { teamSetId: m.sourceTeamSetId }) : null
  const slotIdOf = new Map<string, number>()
  const keyOfSlot = new Map<number, string>()
  for (const g of groups) {
    g.slots.forEach((x, i) => {
      slotIdOf.set(slotKey(g.key, i), x.id!)
      keyOfSlot.set(x.id!, slotKey(g.key, i))
    })
  }
  const rows: AssignmentRow[] = []
  const assignment: Assignment = {}
  for (const a of assignments) {
    const key = keyOfSlot.get(a.slotId)
    if (!key) continue
    assignment[key] = a.memberId
    rows.push({ key, slotId: a.slotId, memberId: a.memberId, zeusConfirmed: !!a.zeusConfirmedAt, random: a.random, byOther: !a.random && a.assignedById != null && a.assignedById !== a.memberId })
  }
  const guests: Record<string, string> = {}
  for (const x of guestRows) {
    const key = keyOfSlot.get(x.slotId)
    if (key && assignment[key] === undefined) guests[key] = x.name
  }
  /* Weitere Zeus setzt man nicht in den Eckdaten, sondern als feste Besetzung eines Zeus-Slots (wie in der Demo) */
  const fixedOnZeus = groups.flatMap(g => g.slots).filter(x => x.fixedMemberId)
  const zeusRoleIds = fixedOnZeus.length
    ? new Set((await db.select({ id: s.role.id, name: s.role.name, slug: s.role.slug }).from(s.role).where(inArray(s.role.id, [...new Set(fixedOnZeus.map(x => x.roleId))])))
        .filter(r => /zeus/i.test(r.name) || /zeus/i.test(r.slug)).map(r => r.id))
    : new Set<number>()
  const zeusIds = [...new Set([...zeus.map(z => z.memberId), ...fixedOnZeus.filter(x => zeusRoleIds.has(x.roleId)).map(x => x.fixedMemberId!)])]
  const day = berlinDate(m.startsAt)
  const leaves = await db.select({ memberId: s.leave.memberId, fromOn: s.leave.fromOn, toOn: s.leave.toOn, status: s.leave.status })
    .from(s.leave).where(eq(s.leave.status, 'approved'))
  const onLeave = new Set(leaves.filter(l => isOnLeave([l], day)).map(l => l.memberId))
  return {
    m,
    groups,
    assignment,
    assignments: rows,
    guests,
    slotIdOf,
    keyOfSlot,
    zeusIds,
    ups: ups.map(u => u.at),
    dlcIds: dlcs.map(d => d.dlcId),
    signups: new Map(signups.map(x => [x.memberId, { status: x.status, comment: x.comment }])),
    onLeave,
    approval: approval[0] ?? null,
    ref,
  }
}

/** Rückmeldung inkl. Urlaub: bestätigter Urlaub am Missionstag zählt als „Urlaub“, solange keine eigene Rückmeldung da ist */
export function signupOf(st: MissionState, memberId: number): SignupStatus | null {
  return st.signups.get(memberId)?.status ?? (st.onLeave.has(memberId) ? 'leave' : null)
}

export function missionPending(st: MissionState, master: MissionMaster): PendingState {
  const issues = approvalIssues(st.groups, st.m.limitsOverridden, st.ref, approvalContext(master), st.m.limitsFree, limitsAdvisory(st.m.type))
  return pendingState(issues, st.approval?.approvedKeys ?? null)
}

export async function buildSlotting(db: Db, st: MissionState, master: MissionMaster, extraMembers: number[] = [], now = new Date()) {
  const members = [...Object.values(st.assignment), ...extraMembers, ...st.groups.flatMap(g => g.slots.map(x => x.fixedMemberId).filter((x): x is number => !!x))]
  const codeOf = await loadUnlockCodes(db, master, members, { at: st.m.startsAt })
  // Slot-Rotation: Handelnde (Eintragen, Übernehmen) und Inhaber (nur vorläufig)
  const rotation = await loadRotation(db, st, master, [...Object.values(st.assignment), ...extraMembers], now)
  return new Slotting({
    groups: st.groups,
    assignment: st.assignment,
    guests: st.guests,
    zeusConfirmed: new Set(st.assignments.filter(a => a.zeusConfirmed).map(a => a.key)),
    upsPassed: upsPassed(st.ups, now),
    codeOf,
    signupOf: id => signupOf(st, id),
    isBaseRole: id => master.baseRoleIds.has(id),
    rotation,
  })
}

/** Wer die Mission leiten darf (GR-04): Zeus, Missionsbauer oder „Alle Missionen verwalten“ */
export function canManageMission(st: Pick<MissionState, 'm' | 'zeusIds'>, viewer: { memberId: number, permissions: readonly string[] }): boolean {
  return viewer.permissions.includes('mission.manage') || st.zeusIds.includes(viewer.memberId) || st.m.builderId === viewer.memberId
}

/**
 * Teilnahmen anderer ändern (Ja/Später/Nein, Anmeldung entfernen), z. B. wenn jemand kurzfristig nicht an
 * seinen PC kommt: nur die Leitung der Mission (thehairy 07.12.2026, „Missionen erstellen“ reicht nicht mehr).
 */
export function canEditParticipation(st: Pick<MissionState, 'm' | 'zeusIds'>, viewer: { memberId: number, permissions: readonly string[] }): boolean {
  return canManageMission(st, viewer)
}

export async function lastRejection(db: Db, missionId: number) {
  const [r] = await db.select({ reason: s.missionRejection.reason, at: s.missionRejection.rejectedAt, by: s.member.callsign })
    .from(s.missionRejection).leftJoin(s.member, eq(s.member.id, s.missionRejection.rejectedById))
    .where(eq(s.missionRejection.missionId, missionId)).orderBy(desc(s.missionRejection.id)).limit(1)
  return r ?? null
}

export async function memberNames(db: Db, ids: number[]): Promise<Map<number, string>> {
  const uniq = [...new Set(ids)]
  if (!uniq.length) return new Map()
  const rows = await db.select({ id: s.member.id, callsign: s.member.callsign }).from(s.member).where(inArray(s.member.id, uniq))
  return new Map(rows.map(r => [r.id, r.callsign]))
}
