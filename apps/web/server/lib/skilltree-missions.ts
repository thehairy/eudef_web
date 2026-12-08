/*
 * Skilltree Phase 4, zweiter Teil: LMS-Skills an Ausbildungsmissionen (Wunsch thehairy 07.12.2026).
 *
 * An einer Ausbildungsmission hängen ein oder mehrere LMS-Skills (beim Erstellen bzw. unter „Event-Details
 * bearbeiten“). Nach dem AAR hakt jemand mit „Meilensteine vergeben“ je Teilnehmer „bestanden“ ab (nicht bei sich
 * selbst, außer Superuser). Das Portal meldet den Skill dann mit dem Datum der Mission ins LMS – sofort und im Job
 * `skilltree:reports`. Ohne bestätigte Verknüpfung bleibt „bestanden“ vorgemerkt, bis das Konto verknüpft ist.
 */
import { and, asc, eq, inArray, isNotNull, isNull, lte, or, schema as s, type Database } from '@eudef/db'
import { berlinDate } from '@eudef/domain'
import { type Actor, ServiceError } from './member-admin.ts'
import { notifyMembers } from './notifications.ts'
import type { Db } from './people.ts'
import { reportOutcome, reportSkilltreeSkill, retryAfterMs } from './skilltree-report.ts'
import { type Fetcher, isReady, loadSkilltree, loadStoredSkilltree, type SkilltreeConfig, type SkilltreeEnv, usable } from './skilltree.ts'

export interface MissionSkillInput { projectId: string, skillId: string, name: string }

const MAX_SKILLS = 20

/**
 * Skills einer Mission schreiben (beim Erstellen und Bearbeiten). Bestehende Zeilen bleiben (samt „bestanden“);
 * ein Skill, für den schon jemand bestanden hat, lässt sich nicht mehr entfernen.
 */
export async function writeMissionSkills(tx: Db, missionId: number, input: readonly MissionSkillInput[]) {
  const wanted = new Map<string, MissionSkillInput>()
  for (const x of input.slice(0, MAX_SKILLS)) {
    const projectId = x.projectId.trim()
    const skillId = x.skillId.trim()
    if (!projectId || !skillId) continue
    wanted.set(`${projectId}\u0000${skillId}`, { projectId, skillId, name: x.name.trim().slice(0, 256) })
  }
  if (wanted.size) {
    const known = new Set((await loadStoredSkilltree(tx)).projects.map(p => p.projectId))
    const unknown = [...wanted.values()].find(w => !known.has(w.projectId))
    if (unknown) throw new ServiceError(`Das Skilltree-Projekt „${unknown.projectId}“ ist nicht eingetragen.`, 400)
  }
  const have = await tx.select().from(s.missionSkill).where(eq(s.missionSkill.missionId, missionId))
  const drop = have.filter(h => !wanted.has(`${h.lmsProjectId}\u0000${h.lmsSkillId}`))
  if (drop.length) {
    const used = await tx.select({ skillId: s.missionSkillPass.skillId }).from(s.missionSkillPass).where(inArray(s.missionSkillPass.skillId, drop.map(d => d.id))).limit(1)
    if (used.length) {
      const name = drop.find(d => d.id === used[0]!.skillId)
      throw new ServiceError(`Für den Skill „${name?.lmsName || name?.lmsSkillId}“ ist schon „bestanden“ eingetragen; er lässt sich nicht mehr entfernen.`, 409)
    }
    await tx.delete(s.missionSkill).where(inArray(s.missionSkill.id, drop.map(d => d.id)))
  }
  let sort = 0
  for (const w of wanted.values()) {
    const cur = have.find(h => h.lmsProjectId === w.projectId && h.lmsSkillId === w.skillId)
    if (cur) await tx.update(s.missionSkill).set({ lmsName: w.name, sort }).where(eq(s.missionSkill.id, cur.id))
    else await tx.insert(s.missionSkill).values({ missionId, lmsProjectId: w.projectId, lmsSkillId: w.skillId, lmsName: w.name, sort })
    sort++
  }
}

/** Skills einer Mission für Ansicht und Bearbeiten */
export async function missionSkillsOf(db: Db, missionId: number): Promise<MissionSkillInput[]> {
  const rows = await db.select().from(s.missionSkill).where(eq(s.missionSkill.missionId, missionId)).orderBy(asc(s.missionSkill.sort), asc(s.missionSkill.id))
  return rows.map(r => ({ projectId: r.lmsProjectId, skillId: r.lmsSkillId, name: r.lmsName }))
}

type Viewer = Actor & { permissions: readonly string[], isSuperuser: boolean }

const canConfirm = (v: Viewer) => v.isSuperuser || v.permissions.includes('training.milestones')

/** Teilnehmer laut AAR (Personen mit Akte), nach Rufname */
async function participantsOf(db: Db, missionId: number) {
  const [op] = await db.select({ id: s.operation.id }).from(s.operation).where(eq(s.operation.missionId, missionId))
  if (!op) return null
  const rows = await db.select({ id: s.member.id, callsign: s.member.callsign })
    .from(s.participation).innerJoin(s.member, eq(s.member.id, s.participation.memberId))
    .where(and(eq(s.participation.operationId, op.id), eq(s.member.kind, 'person')))
  return rows.sort((a, b) => a.callsign.localeCompare(b.callsign, 'de'))
}

/** Reiter AAR einer Ausbildungsmission: Skills, Teilnehmer, wer bestanden hat und was gemeldet ist */
export async function missionSkillData(db: Db, env: SkilltreeEnv, viewer: Viewer, missionId: number) {
  const [m] = await db.select({ id: s.mission.id, type: s.mission.type }).from(s.mission).where(eq(s.mission.id, missionId))
  if (!m) throw new ServiceError('Diese Mission gibt es nicht.', 404)
  const skills = await db.select().from(s.missionSkill).where(eq(s.missionSkill.missionId, missionId)).orderBy(asc(s.missionSkill.sort), asc(s.missionSkill.id))
  const cfg = await loadSkilltree(db, env)
  const base = { enabled: isReady(cfg), canEdit: canConfirm(viewer), selfId: viewer.id, isSuperuser: viewer.isSuperuser }
  if (!skills.length) return { ...base, afterAar: false, skills: [], members: [] }
  const people = await participantsOf(db, missionId)
  const projectName = (id: string) => cfg.projects.find(p => p.projectId === id)?.name || id
  const out = { ...base, afterAar: !!people, skills: skills.map(k => ({ id: k.id, name: k.lmsName || k.lmsSkillId, project: projectName(k.lmsProjectId) })) }
  if (!people?.length) return { ...out, members: [] }
  const ids = people.map(p => p.id)
  const [links, passes] = await Promise.all([
    db.select({ memberId: s.skilltreeLink.memberId }).from(s.skilltreeLink).where(and(inArray(s.skilltreeLink.memberId, ids), isNotNull(s.skilltreeLink.confirmedAt))),
    db.select({ skillId: s.missionSkillPass.skillId, memberId: s.missionSkillPass.memberId, status: s.missionSkillPass.status, passedAt: s.missionSkillPass.passedAt, detail: s.missionSkillPass.detail, by: s.member.callsign })
      .from(s.missionSkillPass).leftJoin(s.member, eq(s.member.id, s.missionSkillPass.byId))
      .where(inArray(s.missionSkillPass.skillId, skills.map(k => k.id))),
  ])
  const linked = new Set(links.map(l => l.memberId))
  return {
    ...out,
    members: people.map(p => ({
      id: p.id,
      callsign: p.callsign,
      linked: linked.has(p.id),
      passes: passes.filter(x => x.memberId === p.id).map(x => ({ skillId: x.skillId, status: x.status, passedAt: x.passedAt.toISOString(), by: x.by ?? '', detail: x.detail })),
    })),
  }
}

/**
 * „Bestanden“ setzen oder zurücknehmen, für einen Skill und eine oder mehrere Personen. Zurücknehmen nur, solange
 * nichts im LMS angekommen ist. Danach sofort melden (soweit verknüpft).
 */
export async function setMissionSkillPass(db: Database, env: SkilltreeEnv, viewer: Viewer, missionId: number, input: { skillId: number, memberIds: number[], passed: boolean }, fetcher: Fetcher = fetch, now = new Date()) {
  if (!canConfirm(viewer)) throw new ServiceError('Dafür fehlt das Recht „Meilensteine vergeben“.', 403)
  const [skill] = await db.select().from(s.missionSkill).where(and(eq(s.missionSkill.id, input.skillId), eq(s.missionSkill.missionId, missionId)))
  if (!skill) throw new ServiceError('Diesen Skill gibt es an der Mission nicht (mehr).', 404)
  const people = await participantsOf(db, missionId)
  if (!people) throw new ServiceError('„Bestanden“ geht erst nach dem AAR.', 409)
  const ids = [...new Set(input.memberIds)]
  if (!ids.length) throw new ServiceError('Bitte mindestens eine Person wählen.', 400)
  if (ids.some(id => !people.some(p => p.id === id))) throw new ServiceError('Nur Teilnehmer dieser Ausbildung.', 400)
  if (!viewer.isSuperuser && ids.includes(viewer.id)) throw new ServiceError('Das eigene „bestanden“ kann man nicht selbst eintragen.', 403)
  const name = skill.lmsName || skill.lmsSkillId
  const have = await db.select().from(s.missionSkillPass).where(and(eq(s.missionSkillPass.skillId, skill.id), inArray(s.missionSkillPass.memberId, ids)))
  let changed: number[] = []
  if (input.passed) {
    changed = ids.filter(id => !have.some(h => h.memberId === id))
    if (changed.length) {
      await db.transaction(async (tx) => {
        await tx.insert(s.missionSkillPass).values(changed.map(memberId => ({ skillId: skill.id, memberId, byId: viewer.id, passedAt: now })))
        await tx.insert(s.auditLog).values({ actorId: viewer.id, action: 'skilltree.missionPass', entity: 'mission', entityId: String(missionId), data: { skillId: skill.lmsSkillId, projectId: skill.lmsProjectId, memberIds: changed } })
      })
      // Wer (noch) nicht verknüpft ist, erfährt, dass der Skill wartet
      const linked = await db.select({ memberId: s.skilltreeLink.memberId }).from(s.skilltreeLink).where(and(inArray(s.skilltreeLink.memberId, changed), isNotNull(s.skilltreeLink.confirmedAt)))
      const waiting = changed.filter(id => !linked.some(l => l.memberId === id))
      if (waiting.length) {
        await notifyMembers(db, waiting, {
          title: 'Ausbildung bestanden',
          body: `„${name}“ – verknüpfe dein Skilltree-Konto (Profil › Ausbildungen), dann trägt das Portal den Skill im Skilltree ein.`,
          link: '/portal/profil?tab=ausb',
        }, now)
      }
    }
  }
  else {
    const sent = have.filter(h => h.status === 'ok' || h.status === 'approval')
    if (sent.length) throw new ServiceError('Schon an den Skilltree gemeldet – zurücknehmen geht nur noch im Skilltree selbst.', 409)
    changed = have.map(h => h.memberId)
    if (changed.length) {
      await db.transaction(async (tx) => {
        await tx.delete(s.missionSkillPass).where(and(eq(s.missionSkillPass.skillId, skill.id), inArray(s.missionSkillPass.memberId, changed)))
        await tx.insert(s.auditLog).values({ actorId: viewer.id, action: 'skilltree.missionPassUndo', entity: 'mission', entityId: String(missionId), data: { skillId: skill.lmsSkillId, projectId: skill.lmsProjectId, memberIds: changed } })
      })
    }
  }
  const cfg = await loadSkilltree(db, env)
  let report: RunCounts | null = null
  if (input.passed && changed.length && isReady(cfg)) {
    report = { checked: 0, sent: 0, approval: 0, already: 0, errors: 0, deferred: 0 }
    await runMissionSkillReports(db, cfg, fetcher, now, report, MAX_NOW, missionId)
  }
  return { changed: changed.length, report }
}

interface RunCounts { checked: number, sent: number, approval: number, already: number, errors: number, deferred: number }

/** Sofort-Meldung nach dem Abhaken: höchstens so viele, der Rest im Job */
const MAX_NOW = 40

/**
 * Offene „bestanden“ ins LMS melden (Teil des Jobs `skilltree:reports`). Nur Personen mit bestätigter Verknüpfung;
 * Fehler mit wachsender Wartezeit erneut. Zeitpunkt der Meldung = Beginn der Mission.
 */
export async function runMissionSkillReports(db: Db, cfg: SkilltreeConfig, fetcher: Fetcher, now: Date, out: RunCounts, budget: number, missionId?: number): Promise<number> {
  const rows = await db.select({
    skillId: s.missionSkillPass.skillId,
    memberId: s.missionSkillPass.memberId,
    tries: s.missionSkillPass.tries,
    byId: s.missionSkillPass.byId,
    projectId: s.missionSkill.lmsProjectId,
    lmsSkillId: s.missionSkill.lmsSkillId,
    lmsName: s.missionSkill.lmsName,
    missionId: s.mission.id,
    title: s.mission.title,
    startsAt: s.mission.startsAt,
    callsign: s.member.callsign,
    username: s.skilltreeLink.username,
  }).from(s.missionSkillPass)
    .innerJoin(s.missionSkill, eq(s.missionSkill.id, s.missionSkillPass.skillId))
    .innerJoin(s.mission, eq(s.mission.id, s.missionSkill.missionId))
    .innerJoin(s.member, eq(s.member.id, s.missionSkillPass.memberId))
    .innerJoin(s.skilltreeLink, eq(s.skilltreeLink.memberId, s.missionSkillPass.memberId))
    .where(and(
      inArray(s.missionSkillPass.status, ['pending', 'error']),
      or(isNull(s.missionSkillPass.nextTryAt), lte(s.missionSkillPass.nextTryAt, now)),
      isNotNull(s.skilltreeLink.confirmedAt),
      eq(s.member.kind, 'person'),
      isNull(s.member.dischargedOn),
      missionId ? eq(s.mission.id, missionId) : undefined,
    ))
    .orderBy(asc(s.mission.startsAt))
  if (!rows.length) return budget
  const byIds = [...new Set(rows.map(r => r.byId).filter((x): x is number => x != null))]
  const byNames = byIds.length ? await db.select({ id: s.member.id, callsign: s.member.callsign }).from(s.member).where(inArray(s.member.id, byIds)) : []
  for (const r of rows) {
    out.checked++
    const project = usable(cfg).find(p => p.projectId === r.projectId)
    if (!project) continue
    if (budget <= 0) {
      out.deferred++
      continue
    }
    budget--
    const by = byNames.find(b => b.id === r.byId)?.callsign
    const message = `EUDEF-Portal: ${r.callsign} – Ausbildung „${r.title}“ am ${fmtDay(berlinDate(r.startsAt))} bestanden${by ? ` (bestätigt von ${by})` : ''}`
    const tries = r.tries + 1
    let set: Partial<typeof s.missionSkillPass.$inferInsert>
    let outcome: ReturnType<typeof reportOutcome> | 'error'
    try {
      const res = await reportSkilltreeSkill(cfg, project, r.username, r.lmsSkillId, r.startsAt.getTime(), fetcher, { message })
      outcome = res.ok ? reportOutcome(res.result) : 'error'
      const why = (res.result?.explanation ?? '').slice(0, 512)
      if (outcome === 'applied' || outcome === 'approval' || outcome === 'already') {
        set = { status: outcome === 'approval' ? 'approval' : 'ok', detail: outcome === 'already' ? 'schon im Skilltree erreicht – nicht erneut gemeldet' : why, tries, nextTryAt: null, reportedAt: now }
      }
      else if (outcome === 'notApplied') {
        set = { status: 'error', detail: `Nicht angerechnet: ${why}`.slice(0, 512), tries, nextTryAt: new Date(now.getTime() + retryAfterMs(tries)) }
      }
      else {
        const last = res.attempts.at(-1)
        set = { status: 'error', detail: `HTTP ${last?.status ?? '–'} ${last?.detail ?? ''}`.slice(0, 512), tries, nextTryAt: new Date(now.getTime() + retryAfterMs(tries)) }
      }
    }
    catch (e) {
      outcome = 'error'
      set = { status: 'error', detail: (e instanceof Error ? e.message : 'Fehler').slice(0, 512), tries, nextTryAt: new Date(now.getTime() + retryAfterMs(tries)) }
    }
    await db.update(s.missionSkillPass).set(set).where(and(eq(s.missionSkillPass.skillId, r.skillId), eq(s.missionSkillPass.memberId, r.memberId)))
    if (outcome === 'error' || outcome === 'notApplied') {
      out.errors++
      continue
    }
    if (outcome === 'already') {
      out.already++
      continue
    }
    if (outcome === 'approval') out.approval++
    else out.sent++
    await db.insert(s.auditLog).values({ actorId: null, action: 'skilltree.report', entity: 'member', entityId: String(r.memberId), data: { missionId: r.missionId, projectId: r.projectId, skillId: r.lmsSkillId, status: set.status } })
    await notifyMembers(db, [r.memberId], {
      title: outcome === 'approval' ? 'Skilltree: zur Genehmigung eingereicht' : 'Skilltree: Skill eingetragen',
      body: `„${r.lmsName || r.lmsSkillId}“ (Ausbildung „${r.title}“)${outcome === 'approval' ? ' – ein Ausbilder bestätigt ihn im Skilltree.' : ''}`,
      link: '/portal/profil?tab=ausb',
    }, now)
  }
  return budget
}

/** 2026-12-07 → 07.12.2026 */
const fmtDay = (iso: string) => iso.split('-').reverse().join('.')
