/**
 * Ausbildungscenter: Stand der Mitglieder (Stunden je Rolle und Bereich, Meilensteine) und die einmalige Vergabe von
 * Freigaben aus Regeln mit Stunden- oder Meilenstein-Bedingung (Wunsch thehairy 06.12.2026: einmal vergeben, bleibt –
 * auch wenn später Stunden abgezogen werden).
 *
 * Vergabe: trägt die Stufe als eigene Freigabe ein (`unlock.source = 'rule'`), merkt sie sich in `unlock_grant` und
 * schreibt einen Akteneintrag QUALIFIKATION sowie eine Systemnachricht. Läuft im Minutentakt (Job `training:grants`)
 * und sofort nach dem Abhaken eines Meilensteins bzw. dem Speichern der Regeln.
 */
import { and, asc, eq, inArray, isNull, schema as s, sql, type Database } from '@eudef/db'
import {
  berlinDate, ruleConditionMet, conditionProgress, grantRuleMet, lmsKey, isGrantRule, isLiveTrainingRule, type UnlockRule, parseIsoDate, pendingGrants, rawUnlock, ruleBaseMet, ruleConditionText, type TrainingProgress,
  UNLOCK_LABELS, type UnlockCode, type UnlockContext, unlockConditionText, unlockRank, type CalcRules,
} from '@eudef/domain'
import { creditedParticipations } from './aar-credit.ts'
import { calcOr } from './calc-rules.ts'
import { accountsOf } from './hours.ts'
import { type Actor, ServiceError } from './member-admin.ts'
import { notifyMembers } from './notifications.ts'
import type { Db } from './people.ts'
import type { UnlockSnapshot } from './rule-unlocks.ts'

/**
 * Gutgeschriebene Einsatzstunden und Anzahl Einsätze je Mitglied und Rolle (ohne Teilnahmen, die bis zum Feedback
 * zurückgehalten werden)
 */
async function roleHoursOf(db: Db, memberIds: number[], calc: CalcRules) {
  const out = new Map<number, Map<number, number>>()
  const events = new Map<number, Map<number, number>>()
  const areaEvents = new Map<number, Map<number, number>>()
  if (!memberIds.length) return { hours: out, events, areaEvents }
  const rows = await creditedParticipations(db, memberIds, new Date(), { calc })
  for (const r of rows) {
    if (r.memberId == null) continue
    if (r.held) continue
    if (r.areaId != null) {
      let a = areaEvents.get(r.memberId)
      if (!a) areaEvents.set(r.memberId, a = new Map())
      a.set(r.areaId, (a.get(r.areaId) ?? 0) + 1)
    }
    if (r.roleId == null) continue
    let m = out.get(r.memberId)
    if (!m) out.set(r.memberId, m = new Map())
    m.set(r.roleId, (m.get(r.roleId) ?? 0) + r.credit)
    let e = events.get(r.memberId)
    if (!e) events.set(r.memberId, e = new Map())
    e.set(r.roleId, (e.get(r.roleId) ?? 0) + 1)
  }
  return { hours: out, events, areaEvents }
}

/** Erreichte Meilensteine mehrerer Mitglieder */
async function milestonesOf(db: Db, memberIds: number[]) {
  const out = new Map<number, Set<number>>()
  if (!memberIds.length) return out
  const rows = await db.select({ memberId: s.memberMilestone.memberId, id: s.memberMilestone.milestoneId }).from(s.memberMilestone)
    .where(inArray(s.memberMilestone.memberId, memberIds))
  for (const r of rows) {
    let set = out.get(r.memberId)
    if (!set) out.set(r.memberId, set = new Set())
    set.add(r.id)
  }
  return out
}

/** Im Skilltree erreichte Skills/Abzeichen mehrerer Mitglieder (Schlüssel `lmsKey`) */
async function lmsOf(db: Db, memberIds: number[]) {
  const out = new Map<number, Set<string>>()
  if (!memberIds.length) return out
  const rows = await db.select().from(s.memberLmsAchievement).where(inArray(s.memberLmsAchievement.memberId, memberIds))
  for (const r of rows) {
    let set = out.get(r.memberId)
    if (!set) out.set(r.memberId, set = new Set())
    set.add(lmsKey(r.lmsProjectId, r.lmsKind, r.lmsRef))
  }
  return out
}

/**
 * Stand für die Ausbildungscenter-Bedingungen. Einsatzzeit im Bereich = Stundenkonto inkl. Altstunden, Weitergaben und
 * besonderer Zeiten (Wunsch thehairy: alle Stunden im Bereich, egal woher); Ausbildungszeit = Ausbildungszeit des Kontos.
 * Ohne `calc` mit der Rechenregel „Stunden“, die gerade zählt.
 */
export async function trainingProgress(db: Db, memberIds: number[], calc?: CalcRules) {
  const C = await calcOr(db, calc)
  const [{ master, accounts }, roleHours, milestones, lms] = await Promise.all([accountsOf(db, memberIds, C), roleHoursOf(db, memberIds, C), milestonesOf(db, memberIds), lmsOf(db, memberIds)])
  const out = new Map<number, TrainingProgress>()
  for (const id of memberIds) {
    out.set(id, {
      roleHours: roleHours.hours.get(id) ?? new Map(),
      roleEvents: roleHours.events.get(id) ?? new Map(),
      areaEvents: roleHours.areaEvents.get(id) ?? new Map(),
      areas: accounts.get(id) ?? new Map(),
      milestones: milestones.get(id) ?? new Set(),
      lms: lms.get(id) ?? new Set(),
    })
  }
  return { master, progress: out }
}

/**
 * Ausbildungsstand für live berechnete Ausbildungsregeln („Regel“, BUG-27), je Mitglied; null, wenn es keine solche
 * Regel gibt (dann muss niemand den Stand laden). Für `UnlockContext.progress`.
 */
export async function liveRuleProgress(db: Db, rules: readonly UnlockRule[], memberIds: number[]): Promise<Map<number, TrainingProgress> | null> {
  if (!memberIds.length || !rules.some(isLiveTrainingRule)) return null
  return (await trainingProgress(db, [...new Set(memberIds)])).progress
}

/**
 * Freigaben vergeben, deren Ausbildungscenter-Regeln jetzt erfüllt sind. Ohne `memberIds` für alle aktiven Mitglieder.
 * `actorId` = wer den Abgleich ausgelöst hat (Akteneintrag „eingetragen von“), sonst das Portal. Gibt die Zahl der
 * vergebenen Freigaben zurück.
 */
/**
 * Freigaben, die das Ausbildungscenter jetzt vergeben würde, je Mitglied (nur aktive; ohne `memberIds` alle). Vergibt
 * nichts; `calc` = Rechenregeln (Vorschau beim Umschalten in 10 Rechenregeln), sonst die zählenden.
 */
export async function pendingTrainingGrants(db: Db, opts: { memberIds?: number[], calc?: CalcRules } = {}) {
  const none = { members: [] as { id: number, rankId: number | null }[], pending: new Map<number, ReturnType<typeof pendingGrants>>(), master: null, labels: null }
  const [ruleCount] = await db.select({ n: sql<number>`count(distinct ${s.unlockRuleCondition.ruleId})`.mapWith(Number) }).from(s.unlockRuleCondition)
  if (!ruleCount?.n) return none
  const members = await db.select({ id: s.member.id, rankId: s.member.rankId }).from(s.member)
    .where(and(eq(s.member.kind, 'person'), isNull(s.member.dischargedOn), opts.memberIds ? inArray(s.member.id, opts.memberIds.length ? opts.memberIds : [0]) : undefined))
  if (!members.length) return none
  const ids = members.map(m => m.id)
  const [{ master, progress }, own, granted, milestoneRows] = await Promise.all([
    trainingProgress(db, ids, opts.calc),
    db.select().from(s.unlock).where(inArray(s.unlock.memberId, ids)),
    db.select().from(s.unlockGrant).where(inArray(s.unlockGrant.memberId, ids)),
    db.select({ id: s.milestone.id, name: s.milestone.name }).from(s.milestone),
  ])
  if (!master.rules.some(isGrantRule)) return none
  const milestoneName = (id: number) => milestoneRows.find(m => m.id === id)?.name ?? 'Unbekannter Meilenstein'
  const areaName = (id: number) => master.areas.find(a => a.id === id)?.name ?? 'Unbekannter Bereich'
  const labels = { role: master.roleName, rank: master.rankName, area: areaName, milestone: milestoneName }
  const pending = new Map<number, ReturnType<typeof pendingGrants>>()
  for (const m of members) {
    const ctx: UnlockContext = {
      own: new Map(own.filter(u => u.memberId === m.id).map(u => [u.roleId, u.level as UnlockCode])),
      baseRoleIds: master.baseRoleIds,
      lockedRoleIds: master.lockedRoleIds,
      rules: master.rules,
      rankId: m.rankId,
      progress: progress.get(m.id),
    }
    const done = new Map(granted.filter(g => g.memberId === m.id).map(g => [g.roleId, g.level as UnlockCode]))
    const list = pendingGrants(ctx, progress.get(m.id)!, done)
    if (list.length) pending.set(m.id, list)
  }
  return { members, pending, master, labels }
}

/**
 * `before`: Stand der wirksamen Freigaben, bevor der Auslöser etwas geändert hat (z. B. ein im Skilltree erreichter
 * Skill). Dann kündigt Discord auch live berechnete „Regel“-Stufen an, die dadurch neu greifen – ohne `before` nur
 * fest vergebene Stufen und die Regeln, die durch sie greifen.
 */
export async function applyTrainingGrants(db: Db, opts: { memberIds?: number[], actorId?: number | null, von?: string, before?: UnlockSnapshot | null } = {}, now = new Date(), round = 0): Promise<number> {
  const { members, pending, master, labels } = await pendingTrainingGrants(db, { memberIds: opts.memberIds })
  if ((!master || !labels) && !opts.before?.size) return 0
  // Discord (WUN-56): vergebene Stufen und Regeln, die dadurch neu greifen, je Person in einer Ankündigung
  const { announceRuleLines, ruleGains, ruleLabels, unlockSnapshot } = await import('./rule-unlocks.ts')
  const memberIds = members.filter(m => pending.get(m.id)?.length).map(m => m.id)
  const watch = [...new Set([...memberIds, ...(opts.before?.keys() ?? [])])]
  const before = opts.before ?? (memberIds.length ? await unlockSnapshot(db, memberIds).catch(() => null) : null)
  const announce = new Map<number, { role: string, level: string, why: string }[]>()
  let n = 0
  for (const m of (master && labels ? members : [])) {
    const list = pending.get(m.id)
    if (!list?.length) continue
    const lines: string[] = []
    await db.transaction(async (tx) => {
      for (const g of list) {
        await tx.insert(s.unlock).values({ memberId: m.id, roleId: g.roleId, level: g.level as 'X' | '1' | '2', source: 'rule' })
          .onDuplicateKeyUpdate({ set: { level: g.level as 'X' | '1' | '2', source: 'rule' } })
        await tx.insert(s.unlockGrant).values({ memberId: m.id, roleId: g.roleId, level: g.level as 'X' | '1' | '2', at: now })
          .onDuplicateKeyUpdate({ set: { level: g.level as 'X' | '1' | '2', at: now } })
        lines.push(`${master!.roleName(g.roleId)}: ${UNLOCK_LABELS[g.level]} (${unlockConditionText(g.rule, labels!)})`)
        let list = announce.get(m.id)
        if (!list) announce.set(m.id, list = [])
        list.push({ role: master!.roleName(g.roleId), level: UNLOCK_LABELS[g.level], why: unlockConditionText(g.rule, labels!) })
      }
      await tx.insert(s.recordEntry).values({
        memberId: m.id,
        date: berlinDate(now),
        kind: 'QUALIFIKATION',
        text: `Slotfreigabe aus dem Ausbildungscenter: ${lines.join('; ')}`,
        byId: opts.actorId ?? null,
        byName: opts.actorId ? '' : 'Ausbildungscenter',
      })
      await tx.insert(s.auditLog).values({ actorId: opts.actorId ?? null, action: 'training.grant', entity: 'member', entityId: String(m.id), data: { grants: list.map(g => ({ roleId: g.roleId, level: g.level, ruleId: g.rule.id })) } })
      await notifyMembers(tx, [m.id], {
        title: list.length === 1 ? 'Neue Slotfreigabe' : 'Neue Slotfreigaben',
        body: lines.join('\n'),
        link: '/portal/profil?tab=ausb',
      }, now)
    })
    n += list.length
  }
  if ((announce.size || opts.before?.size) && before && watch.length) {
    try {
      const granted = new Set([...pending].flatMap(([id, l]) => l.map(g => `${id}:${g.roleId}`)))
      const after = await unlockSnapshot(db, watch)
      const gains = ruleGains(before, after, (id, roleId) => granted.has(`${id}:${roleId}`))
      if (gains.size) {
        // ohne Regeln mit fester Vergabe fehlen Stamm und Namen noch: dann aus den Stammdaten
        const m = master ?? await (await import('./mission-data.ts')).loadMaster(db)
        const lab = labels ?? await ruleLabels(db, m)
        for (const [id, list] of gains) {
          let lines = announce.get(id)
          if (!lines) announce.set(id, lines = [])
          lines.push(...list.map(g => ({ role: m.roleName(g.roleId), level: UNLOCK_LABELS[g.code], why: unlockConditionText(g.rule, lab) })))
        }
      }
      if (announce.size) await announceRuleLines(db, announce, opts.von ?? 'Ausbildungscenter', now)
    }
    catch (e) {
      console.error('[training] Discord-Ankündigung', e)
    }
  }
  // Ketten (BUG-27): Eine eben vergebene Freigabe kann „Rolle hat Freigabe“ einer anderen Regel erfüllen. Höchstens
  // ein paar Runden; ein Kreis vergibt nichts Neues und endet von selbst.
  if (n && master && round < 5 && master.rules.some(r => r.conditions?.some(c => c.kind === 'roleUnlock'))) {
    n += await applyTrainingGrants(db, { ...opts, memberIds, before: null }, now, round + 1)
  }
  return n
}

/* ------------------------------------------------------------------ Profil-Reiter „Ausbildungen“ */

/**
 * Meilensteine je Bereich mit Haken und der Fortschritt zu den Freigaben aus dem Ausbildungscenter.
 * Sichtbar für alle, die das Profil öffnen dürfen; `canEdit` = Meilensteine abhaken.
 */
export async function memberTraining(db: Db, memberId: number, canEdit: boolean) {
  const [person] = await db.select({ id: s.member.id, rankId: s.member.rankId }).from(s.member)
    .where(and(eq(s.member.id, memberId), eq(s.member.kind, 'person'))).limit(1)
  if (!person) return null
  const [{ master, progress }, milestones, achieved, own, granted] = await Promise.all([
    trainingProgress(db, [memberId]),
    db.select().from(s.milestone).orderBy(asc(s.milestone.sort), asc(s.milestone.id)),
    db.select({ id: s.memberMilestone.milestoneId, on: s.memberMilestone.achievedOn, note: s.memberMilestone.note, by: s.member.callsign })
      .from(s.memberMilestone).leftJoin(s.member, eq(s.member.id, s.memberMilestone.byId)).where(eq(s.memberMilestone.memberId, memberId)),
    db.select().from(s.unlock).where(eq(s.unlock.memberId, memberId)),
    db.select().from(s.unlockGrant).where(eq(s.unlockGrant.memberId, memberId)),
  ])
  const p = progress.get(memberId)!
  const msName = (id: number) => milestones.find(m => m.id === id)?.name ?? 'Unbekannter Meilenstein'
  const areaName = (id: number) => master.areas.find(a => a.id === id)?.name ?? 'Unbekannter Bereich'
  const labels = { role: master.roleName, rank: master.rankName, area: areaName, milestone: msName }
  const ctx: UnlockContext = {
    own: new Map(own.map(u => [u.roleId, u.level as UnlockCode])),
    baseRoleIds: master.baseRoleIds,
    lockedRoleIds: master.lockedRoleIds,
    rules: master.rules,
    rankId: person.rankId,
    progress: p,
  }
  const done = new Map(granted.map(g => [g.roleId, g.level as UnlockCode]))

  /* Ziele: je Regel mit Ausbildungsbedingung und Zielrolle der Stand */
  const goals = master.rules.filter(r => isGrantRule(r) || isLiveTrainingRule(r)).flatMap(r => r.thenRoleIds.map((roleId) => {
    const role = master.roles.get(roleId)
    const raw = rawUnlock(ctx, roleId)
    const need = unlockRank(r.thenLevel)
    /* „Regel“ (live): erfüllt = 'rule', gilt nur solange; „Fest“: einmal vergeben = 'granted' */
    const status = r.live
      ? raw === 'N' ? 'blocked' as const : unlockRank(raw) >= need ? 'have' as const : grantRuleMet(ctx, r, p) ? 'rule' as const : 'open' as const
      : unlockRank(done.get(roleId) ?? '-') >= need
        ? 'granted' as const
        : raw === 'N' ? 'blocked' as const : unlockRank(raw) >= need ? 'have' as const : 'open' as const
    /* `or` = ODER zur vorigen Bedingung (UND bindet stärker); der Rollen-/Rang-Teil gilt immer zusätzlich (UND) */
    const parts: { text: string, have: number | null, need: number | null, met: boolean, unit: 'h' | 'x' | null, or: boolean, base: boolean, lms?: boolean }[] = []
    if (r.ifRoleId !== null || r.rankIds?.length) {
      parts.push({ text: unlockConditionText({ ...r, conditions: [] }, labels), have: null, need: null, met: ruleBaseMet(ctx, r), unit: null, or: false, base: true })
    }
    for (const [ci, c] of (r.conditions ?? []).entries()) {
      const x = conditionProgress(c, p)
      const yesNo = c.kind === 'milestone' || c.kind === 'lms' || c.kind === 'roleUnlock'
      parts.push({ text: ruleConditionText(c, labels), have: yesNo ? null : x.have, need: yesNo ? null : x.need, met: ruleConditionMet(ctx, c, p), unit: yesNo ? null : c.kind === 'roleEvents' || c.kind === 'areaEvents' ? 'x' : 'h', or: ci > 0 && !!c.or, base: false, ...(c.kind === 'lms' ? { lms: true } : {}) })
    }
    return {
      ruleId: r.id,
      roleId,
      role: role?.name ?? 'Unbekannte Rolle',
      areaId: role?.areaId ?? null,
      level: r.thenLevel,
      levelLabel: UNLOCK_LABELS[r.thenLevel],
      live: !!r.live,
      status,
      grantedAt: status === 'granted' ? granted.find(g => g.roleId === roleId)?.at ?? null : null,
      parts,
    }
  })).filter(g => !master.roles.get(g.roleId)?.disabled)

  return {
    canEdit,
    areas: master.areas.map(a => ({
      id: a.id,
      code: a.code,
      name: a.name,
      color: a.color,
      milestones: milestones.filter(m => m.areaId === a.id).map((m) => {
        const got = achieved.find(x => x.id === m.id)
        return {
          id: m.id,
          name: m.name,
          description: m.description ?? '',
          /** Abgeschlossen durch den Skilltree: dann nicht von Hand abhakbar */
          lms: m.lmsProjectId && m.lmsRef ? { kind: m.lmsKind ?? 'skill', name: m.lmsName ?? m.lmsRef } : null,
          achieved: got ? { on: got.on, by: got.by ?? '', note: got.note } : null,
        }
      }),
      operationHours: p.areas.get(a.id)?.operation ?? 0,
      trainingHours: p.areas.get(a.id)?.training ?? 0,
    })),
    goals,
  }
}

type Tx = Parameters<Parameters<Database['transaction']>[0]>[0]

/** Gemeinsamer Teil von Hand und aus dem Skilltree: Zeile, Akteneintrag, Protokoll, Glocke */
async function writeMilestone(tx: Tx, input: {
  memberId: number
  milestoneId: number
  label: string
  name: string
  achieved: boolean
  day: string
  note: string
  by: { id: number | null, name: string }
  action: string
}, now: Date) {
  const { memberId, milestoneId, label } = input
  if (input.achieved) {
    await tx.insert(s.memberMilestone).values({ memberId, milestoneId, achievedOn: input.day, byId: input.by.id, note: input.note })
  }
  else {
    await tx.delete(s.memberMilestone).where(and(eq(s.memberMilestone.memberId, memberId), eq(s.memberMilestone.milestoneId, milestoneId)))
  }
  await tx.insert(s.recordEntry).values({
    memberId,
    date: input.achieved ? input.day : berlinDate(now),
    kind: 'QUALIFIKATION',
    text: input.achieved ? `Meilenstein erreicht: ${label}` : `Meilenstein zurückgenommen: ${label}`,
    byId: input.by.id,
    byName: input.by.name,
    comment: input.note || null,
  })
  await tx.insert(s.auditLog).values({ actorId: input.by.id, action: input.action, entity: 'member', entityId: String(memberId), data: { milestoneId, name: input.name, date: input.day, note: input.note } })
  if (input.achieved) {
    await notifyMembers(tx, [memberId], { title: 'Meilenstein erreicht', body: label, link: '/portal/profil?tab=ausb' }, now)
  }
}

async function milestoneLabel(db: Db, milestoneId: number) {
  const [m] = await db.select({ id: s.milestone.id, name: s.milestone.name, areaId: s.milestone.areaId, lms: s.milestone.lmsRef }).from(s.milestone).where(eq(s.milestone.id, milestoneId))
  if (!m) return null
  const [area] = await db.select({ code: s.area.code }).from(s.area).where(eq(s.area.id, m.areaId))
  return { ...m, label: `${m.name} (${area?.code ?? '–'})` }
}

/** Meilenstein abhaken oder zurücknehmen, mit Akteneintrag; Abhaken wendet danach gleich die Regeln an */
export async function setMemberMilestone(db: Database, actor: Actor, memberId: number, milestoneId: number, input: { achieved: boolean, date?: string, note?: string }, now = new Date()) {
  const [person] = await db.select({ id: s.member.id, dischargedOn: s.member.dischargedOn }).from(s.member)
    .where(and(eq(s.member.id, memberId), eq(s.member.kind, 'person'))).limit(1)
  if (!person) throw new ServiceError('Diese Person gibt es nicht.', 404)
  const m = await milestoneLabel(db, milestoneId)
  if (!m) throw new ServiceError('Meilenstein nicht gefunden.', 404)
  // Eine Seite führt: Meilensteine mit Skilltree-Bezug kommen nur aus dem LMS (Zuordnung im Ausbildungscenter lösen, um von Hand zu pflegen)
  if (m.lms) throw new ServiceError('Dieser Meilenstein wird vom Skilltree abgehakt und lässt sich hier nicht von Hand ändern.', 409)
  const day = input.date ?? berlinDate(now)
  if (!parseIsoDate(day)) throw new ServiceError('Ungültiges Datum.')
  if (day > berlinDate(now)) throw new ServiceError('Das Datum liegt in der Zukunft.')
  const note = (input.note ?? '').trim().slice(0, 512)
  const changed = await db.transaction(async (tx) => {
    const [cur] = await tx.select().from(s.memberMilestone).where(and(eq(s.memberMilestone.memberId, memberId), eq(s.memberMilestone.milestoneId, milestoneId))).for('update')
    if (input.achieved === !!cur) return false
    await writeMilestone(tx, {
      memberId,
      milestoneId,
      label: m.label,
      name: m.name,
      achieved: input.achieved,
      day,
      note,
      by: { id: actor.id, name: actor.callsign },
      action: input.achieved ? 'training.milestone' : 'training.milestoneRevoke',
    }, now)
    return true
  })
  const granted = changed && input.achieved && !person.dischargedOn ? await applyTrainingGrants(db, { memberIds: [memberId], actorId: actor.id, von: actor.callsign }, now) : 0
  return { changed, granted }
}

/**
 * Wirksame Freigaben vor einer Änderung aus dem Skilltree, damit danach auch neu greifende „Regel“-Stufen auf Discord
 * angekündigt werden (Meldung thehairy 18.12.2026). Ein Fehler hier verhindert nie das Eintragen.
 */
async function snapshotBefore(db: Db, memberIds: number[]): Promise<UnlockSnapshot | null> {
  const ids = [...new Set(memberIds)]
  if (!ids.length) return null
  try {
    return await (await import('./rule-unlocks.ts')).unlockSnapshot(db, ids)
  }
  catch (e) {
    console.error('[training] Vorher-Stand für Discord', e)
    return null
  }
}
const onlyFor = (snap: UnlockSnapshot | null, ids: Set<number>): UnlockSnapshot | null =>
  snap ? new Map([...snap].filter(([id]) => ids.has(id))) : null

/**
 * Phase 3 Skilltree: im LMS erreichte Meilensteine eintragen, einmalig (bleibt, auch wenn das LMS es später zurücknimmt),
 * mit dem Datum aus dem LMS, Akteneintrag „von Skilltree“ und Glocke. Danach die Regeln der Betroffenen anwenden.
 */
export async function awardSkilltreeMilestones(db: Database, awards: { memberId: number, milestoneId: number, achievedOn: string, lmsName: string }[], now = new Date()) {
  const touched = new Set<number>()
  const before = await snapshotBefore(db, awards.map(a => a.memberId))
  let awarded = 0
  for (const a of awards) {
    const m = await milestoneLabel(db, a.milestoneId)
    if (!m?.lms) continue
    // Datum aus dem LMS als Kalendertag in Berlin, nie in der Zukunft
    const day = [berlinDate(new Date(a.achievedOn)), berlinDate(now)].sort()[0]!
    const done = await db.transaction(async (tx) => {
      const [cur] = await tx.select().from(s.memberMilestone).where(and(eq(s.memberMilestone.memberId, a.memberId), eq(s.memberMilestone.milestoneId, a.milestoneId))).for('update')
      if (cur) return false
      await writeMilestone(tx, {
        memberId: a.memberId,
        milestoneId: a.milestoneId,
        label: m.label,
        name: m.name,
        achieved: true,
        day,
        note: `Skilltree: ${a.lmsName}`.slice(0, 512),
        by: { id: null, name: 'Skilltree' },
        action: 'training.milestoneLms',
      }, now)
      return true
    })
    if (done) {
      awarded++
      touched.add(a.memberId)
    }
  }
  const granted = touched.size ? await applyTrainingGrants(db, { memberIds: [...touched], von: 'Skilltree', before: onlyFor(before, touched) }, now) : 0
  return { awarded, members: touched.size, granted }
}

/**
 * Vom LMS zurückgenommene Skills/Abzeichen austragen (Rücknahme-Prüfung, Entscheidung thehairy 18.12.2026): Merker für Freigabe-Regeln löschen, vom Skilltree abgehakte Meilensteine wieder öffnen (Akteneintrag
 * „Meilenstein zurückgenommen“). Fest vergebene Freigaben bleiben wie beim Stundenabzug; live berechnete „Regel“-Stufen
 * fallen damit von selbst weg. Je Mitglied eine Glocke.
 */
export async function revokeLmsItems(db: Database, list: { memberId: number, projectId: string, kind: 'badge' | 'skill', ref: string, name: string, rule: boolean, milestoneIds: number[] }[], now = new Date(), actorId: number | null = null) {
  const byMember = new Map<number, string[]>()
  let revoked = 0
  for (const r of list) {
    const label = `${r.kind === 'badge' ? 'Abzeichen' : 'Skill'} „${r.name}“`
    let changed = false
    if (r.rule) {
      const res = await db.delete(s.memberLmsAchievement).where(and(eq(s.memberLmsAchievement.memberId, r.memberId), eq(s.memberLmsAchievement.lmsProjectId, r.projectId), eq(s.memberLmsAchievement.lmsKind, r.kind), eq(s.memberLmsAchievement.lmsRef, r.ref)))
      if (res[0].affectedRows) {
        changed = true
        await db.insert(s.auditLog).values({ actorId, action: 'training.lmsRevoked', entity: 'member', entityId: String(r.memberId), data: { projectId: r.projectId, kind: r.kind, ref: r.ref, name: r.name } })
      }
    }
    for (const milestoneId of r.milestoneIds) {
      const m = await milestoneLabel(db, milestoneId)
      if (!m) continue
      const done = await db.transaction(async (tx) => {
        const [cur] = await tx.select().from(s.memberMilestone).where(and(eq(s.memberMilestone.memberId, r.memberId), eq(s.memberMilestone.milestoneId, milestoneId))).for('update')
        if (!cur || cur.byId !== null) return false
        await writeMilestone(tx, {
          memberId: r.memberId,
          milestoneId,
          label: m.label,
          name: m.name,
          achieved: false,
          day: berlinDate(now),
          note: `Skilltree: ${label} nicht mehr erreicht`.slice(0, 512),
          by: { id: actorId, name: actorId ? '' : 'Skilltree' },
          action: 'training.milestoneLmsRevoked',
        }, now)
        return true
      })
      if (done) changed = true
    }
    if (!changed) continue
    revoked++
    let names = byMember.get(r.memberId)
    if (!names) byMember.set(r.memberId, names = [])
    names.push(label)
  }
  for (const [memberId, names] of byMember) {
    await notifyMembers(db, [memberId], {
      title: 'Skilltree: Ausbildung zurückgenommen',
      body: `Der Skilltree meldet ${names.join(', ')} nicht mehr als erreicht. Im Portal gilt das wieder als offen; schon fest vergebene Slotfreigaben bleiben.`,
      link: '/portal/profil?tab=ausb',
    }, now)
  }
  return { revoked, members: byMember.size }
}

/**
 * Im LMS erreichte Skills/Abzeichen eintragen, die bedingte Freigaben direkt abfragen (WUN-52). Einmalig: bleibt, auch
 * wenn das LMS es später zurücknimmt. Danach die Regeln der Betroffenen anwenden (Akteneintrag und Glocke kommen mit
 * der Freigabe).
 */
export async function recordLmsAchievements(db: Database, list: { memberId: number, projectId: string, kind: 'badge' | 'skill', ref: string, achievedOn: string }[], now = new Date()) {
  const touched = new Set<number>()
  const before = await snapshotBefore(db, list.map(a => a.memberId))
  for (const a of list) {
    const day = [berlinDate(new Date(a.achievedOn)), berlinDate(now)].sort()[0]!
    const res = await db.insert(s.memberLmsAchievement).ignore()
      .values({ memberId: a.memberId, lmsProjectId: a.projectId, lmsKind: a.kind, lmsRef: a.ref, achievedOn: day })
    if (res[0].affectedRows) touched.add(a.memberId)
  }
  const granted = touched.size ? await applyTrainingGrants(db, { memberIds: [...touched], von: 'Skilltree', before: onlyFor(before, touched) }, now) : 0
  return { skills: list.length, granted }
}
