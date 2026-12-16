/*
 * Skilltree Phase 4: Skilltree-Meldungen. Je Bereich im Ausbildungscenter: LMS-Skill + Bedingungen (Stunden,
 * Einsätze, Meilensteine wie bei den bedingten Freigaben). Der Job `skilltree:reports` meldet den Skill einmal je
 * Mitglied mit bestätigter Verknüpfung, sobald die Bedingungen erfüllt sind (Wunsch thehairy 07.12.2026, z. B.
 * „10 Stunden Kern-Infanterie“, „1 Event als Grenadier“).
 *
 * Auch Altbestand (Entscheidung thehairy 07.12.2026, ersetzt „Nur ab jetzt“): Wer die Bedingungen beim Anlegen
 * schon erfüllt, wird beim nächsten Lauf ebenfalls gemeldet (max. 40 Meldungen je Lauf, Rest in den Folgeläufen).
 * Begründung im LMS (approvalRequestedMsg): „EUDEF-Portal: <Rufname> – <Bedingungen>“, damit Genehmiger im LMS sehen,
 * wer hinter der E-Mail-Adresse steckt (Wunsch thehairy 07.12.2026).
 */
import { and, asc, eq, inArray, isNotNull, isNull, schema as s, sql, type Database } from '@eudef/db'
import { type CalcRules, conditionGroups, conditionProgress, type RuleCondition, ruleConditionsText, type TrainingProgress } from '@eudef/domain'
import { type Actor, ServiceError } from './member-admin.ts'
import { toRuleCondition } from './mission-data.ts'
import { notifyMembers } from './notifications.ts'
import type { Db } from './people.ts'
import { reportOutcome, reportSkilltreeSkill, retryAfterMs } from './skilltree-report.ts'
import { runMissionSkillReports } from './skilltree-missions.ts'
import { type Fetcher, isReady, loadSkilltree, type SkilltreeConfig, type SkilltreeEnv, usable } from './skilltree.ts'
import { trainingProgress } from './training.ts'

/** Höchstzahl Meldungen je Lauf (Cron auf dem Webhosting: kurz halten, der Rest folgt im nächsten Lauf) */
export const MAX_PER_RUN = 40

export interface SkilltreeReportInput {
  areaId: number
  lmsProjectId: string
  lmsSkillId: string
  lmsName?: string
  conditions: RuleCondition[]
}

export const conditionsMet = (list: readonly RuleCondition[], p: TrainingProgress) =>
  list.length > 0 && conditionGroups(list).some(g => g.every(c => conditionProgress(c, p).met))

function conditionRow(reportId: number, c: RuleCondition, sort: number): typeof s.skilltreeReportCondition.$inferInsert {
  const orBefore = sort > 0 && !!c.or
  if (c.kind === 'milestone') return { reportId, kind: 'milestone', milestoneId: c.milestoneId, orBefore, sort }
  if (c.kind === 'lms') throw new ServiceError('Skilltree-Skills gehen bei Skilltree-Meldungen nicht als Bedingung.', 400)
  if (c.kind === 'roleUnlock') throw new ServiceError('„Rolle hat Freigabe“ geht bei Skilltree-Meldungen nicht als Bedingung.', 400)
  if (c.kind === 'roleHours') return { reportId, kind: 'role_hours', roleId: c.roleId, hours: c.hours, orBefore, sort }
  if (c.kind === 'roleEvents') return { reportId, kind: 'role_events', roleId: c.roleId, hours: c.count, orBefore, sort }
  if (c.kind === 'areaEvents') return { reportId, kind: 'area_events', areaId: c.areaId, hours: c.count, orBefore, sort }
  return { reportId, kind: c.type === 'training' ? 'area_training' : 'area_operation', areaId: c.areaId, hours: c.hours, orBefore, sort }
}

/** Alle Meldungen mit Bedingungen (Reihenfolge je Bereich) */
async function loadReports(db: Db) {
  const [reports, conds] = await Promise.all([
    db.select().from(s.skilltreeReport).orderBy(asc(s.skilltreeReport.areaId), asc(s.skilltreeReport.sort), asc(s.skilltreeReport.id)),
    db.select().from(s.skilltreeReportCondition).orderBy(asc(s.skilltreeReportCondition.sort), asc(s.skilltreeReportCondition.id)),
  ])
  return reports.map(r => ({ ...r, conditions: conds.filter(c => c.reportId === r.id).map(toRuleCondition).filter(c => c !== null) }))
}

/**
 * Vorschau für 10 Rechenregeln: welche Meldungen mit Stunden- oder Einsatz-Bedingung für verknüpfte Mitglieder fällig
 * wären (noch nicht gemeldet oder nur mit Fehler), gerechnet mit `calc`. Meldet nichts.
 */
export async function skilltreeReportsDue(db: Db, calc: CalcRules): Promise<{ memberId: number, reportId: number, name: string }[]> {
  const reports = (await loadReports(db)).filter(r => r.conditions.length)
  if (!reports.length) return []
  const links = await db.select({ memberId: s.skilltreeLink.memberId }).from(s.skilltreeLink).innerJoin(s.member, eq(s.member.id, s.skilltreeLink.memberId))
    .where(and(isNotNull(s.skilltreeLink.confirmedAt), eq(s.member.kind, 'person'), isNull(s.member.dischargedOn)))
  if (!links.length) return []
  const ids = links.map(l => l.memberId)
  const [{ progress }, sent] = await Promise.all([
    trainingProgress(db, ids, calc),
    db.select({ reportId: s.skilltreeReportSent.reportId, memberId: s.skilltreeReportSent.memberId, status: s.skilltreeReportSent.status })
      .from(s.skilltreeReportSent).where(inArray(s.skilltreeReportSent.memberId, ids)),
  ])
  const out: { memberId: number, reportId: number, name: string }[] = []
  for (const r of reports) {
    for (const id of ids) {
      if (sent.some(x => x.reportId === r.id && x.memberId === id && x.status !== 'error')) continue
      if (conditionsMet(r.conditions, progress.get(id)!)) out.push({ memberId: id, reportId: r.id, name: r.lmsName || r.lmsSkillId })
    }
  }
  return out
}

/** Für das Ausbildungscenter: Meldungen mit Bedingungen und Zählern je Stand */
export async function listSkilltreeReports(db: Db) {
  const [reports, counts] = await Promise.all([
    loadReports(db),
    db.select({ reportId: s.skilltreeReportSent.reportId, status: s.skilltreeReportSent.status, n: sql<number>`count(*)`.mapWith(Number) })
      .from(s.skilltreeReportSent).groupBy(s.skilltreeReportSent.reportId, s.skilltreeReportSent.status),
  ])
  return reports.map(r => ({
    id: r.id,
    areaId: r.areaId,
    lmsProjectId: r.lmsProjectId,
    lmsSkillId: r.lmsSkillId,
    lmsName: r.lmsName,
    conditions: r.conditions,
    counts: Object.fromEntries(['ok', 'approval', 'error'].map(k => [k, counts.find(c => c.reportId === r.id && c.status === k)?.n ?? 0])) as Record<'ok' | 'approval' | 'error', number>,
  }))
}

/** Bedingungen prüfen und säubern (wie bei den Ausbildungsregeln) */
async function cleanConditions(db: Db, list: RuleCondition[]): Promise<RuleCondition[]> {
  const [roleRows, areaRows, msRows] = await Promise.all([
    db.select({ id: s.role.id }).from(s.role),
    db.select({ id: s.area.id }).from(s.area),
    db.select({ id: s.milestone.id }).from(s.milestone),
  ])
  const roleIds = new Set(roleRows.map(r => r.id))
  const areaIds = new Set(areaRows.map(r => r.id))
  const msIds = new Set(msRows.map(r => r.id))
  if (!list.length) throw new ServiceError('Bitte mindestens eine Bedingung angeben.', 400)
  return list.map(({ or, ...rest }, i) => (i > 0 && or ? { ...rest, or: true } : rest) as RuleCondition).map((c) => {
    // Skill → Skill regelt das LMS selbst (Abhängigkeiten); hier nur Portal-Daten
    if (c.kind === 'lms') throw new ServiceError('Skilltree-Skills gehen bei Skilltree-Meldungen nicht als Bedingung.', 400)
    if (c.kind === 'roleUnlock') throw new ServiceError('„Rolle hat Freigabe“ geht bei Skilltree-Meldungen nicht als Bedingung.', 400)
    if (c.kind === 'milestone') {
      if (!msIds.has(c.milestoneId)) throw new ServiceError('Unbekannter Meilenstein.', 400)
      return c
    }
    if (c.kind === 'roleEvents') {
      if (!roleIds.has(c.roleId)) throw new ServiceError('Unbekannte Rolle bei den Einsätzen.', 400)
      if (!(Number.isInteger(c.count) && c.count > 0 && c.count <= 9999)) throw new ServiceError('Bitte eine Anzahl Einsätze über 0 angeben.', 400)
      return c
    }
    if (c.kind === 'areaEvents') {
      if (!areaIds.has(c.areaId)) throw new ServiceError('Unbekannter Bereich bei den Einsätzen.', 400)
      if (!(Number.isInteger(c.count) && c.count > 0 && c.count <= 9999)) throw new ServiceError('Bitte eine Anzahl Einsätze über 0 angeben.', 400)
      return c
    }
    if (!(c.hours > 0 && c.hours <= 99999)) throw new ServiceError('Bitte eine Stundenzahl über 0 angeben.', 400)
    const hours = Math.round(c.hours * 100) / 100
    if (c.kind === 'roleHours') {
      if (!roleIds.has(c.roleId)) throw new ServiceError('Unbekannte Rolle bei den Stunden.', 400)
      return { ...c, hours }
    }
    if (!areaIds.has(c.areaId)) throw new ServiceError('Unbekannter Bereich bei den Stunden.', 400)
    return { ...c, hours }
  })
}

/** Wie viele verknüpfte aktive Mitglieder die Bedingungen schon erfüllen und noch nicht gemeldet sind (für den Hinweis) */
async function countDue(db: Db, reportId: number, conditions: RuleCondition[]) {
  const links = await db.select({ memberId: s.skilltreeLink.memberId })
    .from(s.skilltreeLink).innerJoin(s.member, eq(s.member.id, s.skilltreeLink.memberId))
    .where(and(isNotNull(s.skilltreeLink.confirmedAt), eq(s.member.kind, 'person'), isNull(s.member.dischargedOn)))
  const ids = links.map(l => l.memberId)
  if (!ids.length) return 0
  const [{ progress }, have] = await Promise.all([
    trainingProgress(db, ids),
    db.select({ memberId: s.skilltreeReportSent.memberId, status: s.skilltreeReportSent.status }).from(s.skilltreeReportSent).where(eq(s.skilltreeReportSent.reportId, reportId)),
  ])
  return ids.filter(id => conditionsMet(conditions, progress.get(id)!) && !have.some(h => h.memberId === id && h.status !== 'error')).length
}

/** Meldung anlegen (`id` null) oder ändern; `due` = wer schon erfüllt und beim nächsten Lauf gemeldet wird. Recht: slots.templates (wie Ausbildungscenter). */
export async function saveSkilltreeReport(db: Database, env: SkilltreeEnv, actor: Actor, id: number | null, input: SkilltreeReportInput) {
  const cfg = await loadSkilltree(db, env)
  const projectId = input.lmsProjectId.trim()
  const skillId = input.lmsSkillId.trim()
  if (!cfg.projects.some(p => p.projectId === projectId)) throw new ServiceError('Dieses Skilltree-Projekt ist nicht eingetragen.', 400)
  if (!skillId || skillId.length > 128) throw new ServiceError('Bitte einen Skill wählen.', 400)
  const [area] = await db.select({ id: s.area.id }).from(s.area).where(eq(s.area.id, input.areaId))
  if (!area) throw new ServiceError('Unbekannter Bereich.', 400)
  const conditions = await cleanConditions(db, input.conditions)
  const lmsName = (input.lmsName ?? '').trim().slice(0, 256)
  let reportId = id
  await db.transaction(async (tx) => {
    if (reportId === null) {
      const [{ n }] = await tx.select({ n: sql<number>`count(*)`.mapWith(Number) }).from(s.skilltreeReport).where(eq(s.skilltreeReport.areaId, input.areaId)) as [{ n: number }]
      const [res] = await tx.insert(s.skilltreeReport).values({ areaId: input.areaId, lmsProjectId: projectId, lmsSkillId: skillId, lmsName, sort: n })
      reportId = res.insertId
    }
    else {
      const [old] = await tx.select({ id: s.skilltreeReport.id }).from(s.skilltreeReport).where(eq(s.skilltreeReport.id, reportId))
      if (!old) throw new ServiceError('Diese Skilltree-Meldung gibt es nicht mehr.', 404)
      await tx.update(s.skilltreeReport).set({ areaId: input.areaId, lmsProjectId: projectId, lmsSkillId: skillId, lmsName }).where(eq(s.skilltreeReport.id, reportId))
      await tx.delete(s.skilltreeReportCondition).where(eq(s.skilltreeReportCondition.reportId, reportId))
    }
    await tx.insert(s.skilltreeReportCondition).values(conditions.map((c, i) => conditionRow(reportId!, c, i)))
    await tx.insert(s.auditLog).values({ actorId: actor.id, action: id === null ? 'skilltree.reportAdd' : 'skilltree.reportUpdate', entity: 'skilltree_report', entityId: String(reportId), data: { projectId, skillId, lmsName, conditions } })
  })
  const due = await countDue(db, reportId!, conditions)
  return { id: reportId!, due }
}

export async function deleteSkilltreeReport(db: Database, actor: Actor, id: number) {
  const [old] = await db.select().from(s.skilltreeReport).where(eq(s.skilltreeReport.id, id))
  if (!old) throw new ServiceError('Diese Skilltree-Meldung gibt es nicht mehr.', 404)
  await db.transaction(async (tx) => {
    await tx.delete(s.skilltreeReport).where(eq(s.skilltreeReport.id, id))
    await tx.insert(s.auditLog).values({ actorId: actor.id, action: 'skilltree.reportDelete', entity: 'skilltree_report', entityId: String(id), data: { projectId: old.lmsProjectId, skillId: old.lmsSkillId, lmsName: old.lmsName } })
  })
}

/** Namen für den Bedingungstext in der Begründung */
async function labelsFor(db: Db) {
  const [roles, areas, ms] = await Promise.all([
    db.select({ id: s.role.id, name: s.role.name }).from(s.role),
    db.select({ id: s.area.id, name: s.area.name }).from(s.area),
    db.select({ id: s.milestone.id, name: s.milestone.name }).from(s.milestone),
  ])
  return {
    role: (id: number) => roles.find(r => r.id === id)?.name ?? 'Unbekannte Rolle',
    area: (id: number) => areas.find(a => a.id === id)?.name ?? 'Unbekannter Bereich',
    milestone: (id: number) => ms.find(m => m.id === id)?.name ?? 'Unbekannter Meilenstein',
  }
}

/**
 * Job `skilltree:reports`: erfüllte Meldungen ins LMS schicken. Nur Mitglieder mit bestätigter Verknüpfung; je
 * Meldung und Mitglied einmal (Fehler mit wachsender Wartezeit erneut). `null` = Anbindung aus.
 */
export async function runSkilltreeReports(db: Db, env: SkilltreeEnv, fetcher: Fetcher = fetch, now = new Date()) {
  const cfg = await loadSkilltree(db, env)
  if (!isReady(cfg)) return null
  const out: ReportRunResult = { checked: 0, sent: 0, approval: 0, already: 0, errors: 0, deferred: 0 }
  const left = await runAreaReports(db, cfg, fetcher, now, out)
  // danach „bestanden“ aus Ausbildungsmissionen, mit dem Rest des Kontingents
  await runMissionSkillReports(db, cfg, fetcher, now, out, left)
  return out
}

/** Zähler eines Laufs (Bereichs-Meldungen und Ausbildungsmissionen zusammen) */
export interface ReportRunResult { checked: number, sent: number, approval: number, already: number, errors: number, deferred: number }

/** Bereichs-Meldungen; gibt das restliche Kontingent zurück */
async function runAreaReports(db: Db, cfg: SkilltreeConfig, fetcher: Fetcher, now: Date, out: ReportRunResult): Promise<number> {
  const reports = await loadReports(db)
  if (!reports.length) return MAX_PER_RUN
  const links = await db.select({ memberId: s.skilltreeLink.memberId, username: s.skilltreeLink.username, callsign: s.member.callsign })
    .from(s.skilltreeLink).innerJoin(s.member, eq(s.member.id, s.skilltreeLink.memberId))
    .where(and(isNotNull(s.skilltreeLink.confirmedAt), eq(s.member.kind, 'person'), isNull(s.member.dischargedOn)))
  if (!links.length) return MAX_PER_RUN
  const ids = links.map(l => l.memberId)
  const [{ progress }, sent, labels] = await Promise.all([
    trainingProgress(db, ids),
    db.select().from(s.skilltreeReportSent).where(inArray(s.skilltreeReportSent.memberId, ids)),
    labelsFor(db),
  ])
  let budget = MAX_PER_RUN
  for (const r of reports) {
    const project = usable(cfg).find(p => p.projectId === r.lmsProjectId)
    if (!project || !r.conditions.length) continue
    const why = ruleConditionsText(r.conditions, labels)
    for (const l of links) {
      out.checked++
      const prev = sent.find(x => x.reportId === r.id && x.memberId === l.memberId)
      if (prev && (prev.status !== 'error' || (prev.nextTryAt && prev.nextTryAt > now))) continue
      if (!conditionsMet(r.conditions, progress.get(l.memberId)!)) continue
      if (budget <= 0) {
        out.deferred++
        continue
      }
      budget--
      const tries = (prev?.tries ?? 0) + 1
      let row: typeof s.skilltreeReportSent.$inferInsert
      /* Im LMS schon erreicht: nichts geändert, keine Glocke */
      let already = false
      try {
        const res = await reportSkilltreeSkill(cfg, project, l.username, r.lmsSkillId, now.getTime(), fetcher, { message: `EUDEF-Portal: ${l.callsign} – ${why}` })
        const outcome = res.ok ? reportOutcome(res.result) : null
        const detail = (res.result?.explanation ?? '').slice(0, 512)
        if (outcome === 'applied' || outcome === 'approval' || outcome === 'already') {
          already = outcome === 'already'
          row = { reportId: r.id, memberId: l.memberId, status: outcome === 'approval' ? 'approval' : 'ok', at: now, detail: already ? 'schon im Skilltree erreicht – nicht erneut gemeldet' : detail, tries, nextTryAt: null }
        }
        else if (outcome === 'notApplied') {
          // z. B. Abhängigkeiten im LMS noch offen oder Zeitfenster voll → später erneut
          row = { reportId: r.id, memberId: l.memberId, status: 'error', at: now, detail: `Nicht angerechnet: ${detail}`.slice(0, 512), tries, nextTryAt: new Date(now.getTime() + retryAfterMs(tries)) }
        }
        else {
          const last = res.attempts.at(-1)
          row = { reportId: r.id, memberId: l.memberId, status: 'error', at: now, detail: `HTTP ${last?.status ?? '–'} ${last?.detail ?? ''}`.slice(0, 512), tries, nextTryAt: new Date(now.getTime() + retryAfterMs(tries)) }
        }
      }
      catch (e) {
        row = { reportId: r.id, memberId: l.memberId, status: 'error', at: now, detail: (e instanceof Error ? e.message : 'Fehler').slice(0, 512), tries, nextTryAt: new Date(now.getTime() + retryAfterMs(tries)) }
      }
      await db.insert(s.skilltreeReportSent).values(row).onDuplicateKeyUpdate({ set: { status: row.status, at: row.at, detail: row.detail, tries: row.tries, nextTryAt: row.nextTryAt ?? null } })
      const name = r.lmsName || r.lmsSkillId
      if (row.status === 'error') {
        out.errors++
        continue
      }
      if (already) {
        out.already++
        continue
      }
      if (row.status === 'approval') out.approval++
      else out.sent++
      await db.insert(s.auditLog).values({ actorId: null, action: 'skilltree.report', entity: 'member', entityId: String(l.memberId), data: { reportId: r.id, projectId: r.lmsProjectId, skillId: r.lmsSkillId, status: row.status } })
      await notifyMembers(db, [l.memberId], {
        title: row.status === 'approval' ? 'Skilltree: zur Genehmigung eingereicht' : 'Skilltree: Skill eingetragen',
        body: `„${name}“ (${why})${row.status === 'approval' ? ' – ein Ausbilder bestätigt ihn im Skilltree.' : ''}`,
        link: '/portal/profil?tab=ausb',
      }, now)
    }
  }
  return budget
}
