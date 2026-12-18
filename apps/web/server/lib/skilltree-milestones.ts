/**
 * Skilltree Phase 3: Das LMS hakt Meilensteine im Portal ab. Im Ausbildungscenter bekommt ein Meilenstein optional
 * Projekt + Abzeichen oder Skill aus dem LMS; der Job `skilltree:milestones` (alle 15 Minuten, dazu „Jetzt abgleichen“)
 * prüft die bestätigt verknüpften Konten und trägt Erreichtes einmalig ein. Bedingte Freigaben laufen danach wie
 * beim Abhaken von Hand. Derselbe Lauf holt Skills/Abzeichen, die bedingte Freigaben direkt als Bedingung nutzen (WUN-52).
 */
import { eq, inArray, schema as s, type Database } from '@eudef/db'
import { berlinDate } from '@eudef/domain'
import { type Actor, ServiceError } from './member-admin.ts'
import { notifyMembers, resolveAudience } from './notifications.ts'
import { checkSkilltreeItems, type Fetcher, findSkilltreeMilestones, findSkilltreeRevocations, loadSkilltree, type SkilltreeEnv } from './skilltree.ts'
import { awardSkilltreeMilestones, memberTraining, recordLmsAchievements, revokeLmsItems } from './training.ts'

export async function runSkilltreeMilestones(db: Database, env: SkilltreeEnv, fetcher: Fetcher = fetch, now = new Date()) {
  const found = await findSkilltreeMilestones(db, env, fetcher)
  const res = found.awards.length ? await awardSkilltreeMilestones(db, found.awards, now) : { awarded: 0, members: 0, granted: 0 }
  // Skills/Abzeichen als direkte Bedingung (WUN-52); Freigaben danach wie bei Meilensteinen
  const lms = found.achievements.length ? await recordLmsAchievements(db, found.achievements, now) : { skills: 0, granted: 0 }
  return { checked: found.checked, errors: found.errors, ...res, skills: lms.skills, granted: res.granted + lms.granted }
}

/**
 * BUG-31 „Skills prüfen“: für ein Mitglied sofort im LMS nachsehen, Neues eintragen wie der Job und zeigen, was die
 * Freigabe-Regeln mit Skilltree-Bedingung daraus machen (Ziele wie im Profil › Ausbildungen, mit Status).
 */
export async function checkMemberSkilltree(db: Database, env: SkilltreeEnv, memberId: number, fetcher: Fetcher = fetch, now = new Date()) {
  const found = await checkSkilltreeItems(db, env, memberId, fetcher)
  const ms = found.awards.length ? await awardSkilltreeMilestones(db, found.awards, now) : { awarded: 0, granted: 0 }
  const lms = found.achievements.length ? await recordLmsAchievements(db, found.achievements, now) : { skills: 0, granted: 0 }
  const tr = await memberTraining(db, memberId, false)
  const goals = (tr?.goals ?? []).filter(g => g.parts.some(p => p.lms))
  return {
    username: found.username,
    // fresh = eben erst eingetragen (der Job hätte es beim nächsten Lauf getan)
    items: found.items.map((i) => {
      const fresh = found.achievements.some(a => a.projectId === i.projectId && a.kind === i.kind && a.ref === i.ref)
        || found.awards.some(a => found.milestoneRefs.get(a.milestoneId) === `${i.projectId}|${i.kind}:${i.ref}`)
      return { ...i, fresh, stored: i.stored ?? (fresh && i.lms?.at ? berlinDate(new Date(i.lms.at)) : null) }
    }),
    recorded: found.achievements.length,
    awarded: ms.awarded,
    granted: ms.granted + lms.granted,
    goals,
  }
}

export interface MilestoneLmsInput { projectId: string, kind: 'badge' | 'skill', ref: string, name: string }

/** Zuordnung eines Meilensteins zum Skilltree setzen (null = lösen, danach wieder von Hand) */
export async function setMilestoneLms(db: Database, env: SkilltreeEnv, actor: Actor, milestoneId: number, lms: MilestoneLmsInput | null) {
  const [m] = await db.select({ id: s.milestone.id, name: s.milestone.name }).from(s.milestone).where(eq(s.milestone.id, milestoneId))
  if (!m) throw new ServiceError('Meilenstein nicht gefunden.', 404)
  if (lms) {
    const cfg = await loadSkilltree(db, env)
    if (!cfg.projects.some(p => p.projectId === lms.projectId)) throw new ServiceError('Dieses Skilltree-Projekt ist im Portal nicht eingerichtet.', 400)
    if (!lms.ref.trim()) throw new ServiceError('Bitte ein Abzeichen oder einen Skill wählen.')
  }
  const set = lms
    ? { lmsProjectId: lms.projectId, lmsKind: lms.kind, lmsRef: lms.ref.trim(), lmsName: (lms.name.trim() || lms.ref.trim()).slice(0, 256) }
    : { lmsProjectId: null, lmsKind: null, lmsRef: null, lmsName: null }
  await db.update(s.milestone).set(set).where(eq(s.milestone.id, milestoneId))
  await db.insert(s.auditLog).values({ actorId: actor.id, action: lms ? 'milestones.lms' : 'milestones.lmsRemove', entity: 'milestone', entityId: String(milestoneId), data: { name: m.name, ...set } })
}

/** Stand der letzten Rücknahme-Prüfung (setting), fürs Adminpanel */
export const SKILLTREE_REVOKE_KEY = 'skilltreeRevoke'
export interface SkilltreeRevokeState {
  at: string
  /** geprüfte Konten × Projekte, geprüfte Einträge */
  checked: number
  items: number
  errors: number
  revoked: number
  /** zurückgehalten (Schutz gegen Massenrücknahme); 0 = nichts offen */
  held: number
  heldSample: string[]
  /** Skills/Abzeichen, die das LMS nicht (mehr) kennt – Hinweis statt Rücknahme */
  unknown: { project: string, kind: 'badge' | 'skill', ref: string, name: string }[]
}

/** Ab so vielen Rücknahmen in einem Lauf und mehr als diesem Anteil der geprüften Einträge: anhalten und melden */
export const REVOKE_HOLD_MIN = 5
export const REVOKE_HOLD_SHARE = 0.2

export async function loadRevokeState(db: Database): Promise<SkilltreeRevokeState | null> {
  const [row] = await db.select({ value: s.setting.value }).from(s.setting).where(eq(s.setting.key, SKILLTREE_REVOKE_KEY)).limit(1)
  return (row?.value as SkilltreeRevokeState | undefined) ?? null
}

/**
 * Rücknahme-Prüfung (Job skilltree:revocations, täglich; dazu von Hand): Was das LMS bei schon eingetragenen Skills
 * nicht mehr als erreicht meldet, wird ausgetragen. Schutz: Nimmt ein Lauf ungewöhnlich viel zurück (z. B. nach einem
 * Umbau im LMS), hält er an und meldet es allen mit „Meilensteine vergeben“; übernehmen lässt es sich dann von Hand
 * („Jetzt abgleichen“ zeigt die Liste, `applySkilltreeRevocations` nach Bestätigung).
 */
export async function runSkilltreeRevocations(db: Database, env: SkilltreeEnv, fetcher: Fetcher = fetch, now = new Date(), limits = { min: REVOKE_HOLD_MIN, share: REVOKE_HOLD_SHARE }) {
  const found = await findSkilltreeRevocations(db, env, fetcher)
  const cfg = await loadSkilltree(db, env)
  const projectName = (id: string) => cfg.projects.find(p => p.projectId === id)?.name || id
  const n = found.revocations.length
  const hold = n >= limits.min && n > found.items * limits.share
  const res = hold ? { revoked: 0, members: 0 } : n ? await revokeLmsItems(db, found.revocations, now) : { revoked: 0, members: 0 }
  const state: SkilltreeRevokeState = {
    at: now.toISOString(),
    checked: found.checked,
    items: found.items,
    errors: found.errors,
    revoked: res.revoked,
    held: hold ? n : 0,
    heldSample: hold ? [...new Set(found.revocations.map(r => `${r.name} (${projectName(r.projectId)})`))].slice(0, 10) : [],
    unknown: found.unknown.map(u => ({ project: projectName(u.projectId), kind: u.kind, ref: u.ref, name: u.name })),
  }
  await saveRevokeState(db, state, null)
  if (hold) {
    const to = await resolveAudience(db, { careerIds: [], postIds: [], memberIds: [], permissions: ['training.milestones', 'skilltree.manage'] })
    await notifyMembers(db, to, {
      title: 'Skilltree: Rücknahmen angehalten',
      body: `Der Skilltree meldet ${n} schon eingetragene Skills/Abzeichen nicht mehr als erreicht, etwa ${state.heldSample.slice(0, 3).join(', ')}. Das Portal hat nichts ausgetragen. Unter Adminpanel › Verbindungen › Skilltree lässt es sich prüfen und übernehmen.`,
      link: '/portal/admin/skilltree',
      dedupeKey: `skilltree-revoke-hold-${now.toISOString().slice(0, 10)}`,
    }, now)
  }
  return { checked: found.checked, items: found.items, errors: found.errors, revoked: res.revoked, members: res.members, held: state.held, unknown: state.unknown.length }
}

async function saveRevokeState(db: Database, state: SkilltreeRevokeState, actorId: number | null) {
  await db.insert(s.setting).values({ key: SKILLTREE_REVOKE_KEY, value: state, updatedById: actorId })
    .onDuplicateKeyUpdate({ set: { value: state, updatedById: actorId } })
}

/** Auswahl aus der Vorschau: ein Eintrag je Mitglied + Skill/Abzeichen */
export interface RevocationPick { memberId: number, projectId: string, kind: 'badge' | 'skill', ref: string }

/**
 * „Jetzt abgleichen“ (Wunsch thehairy 18.12.2026): Was der Skilltree nicht mehr als erreicht meldet, nur anzeigen –
 * entfernt wird erst nach Bestätigung (`applySkilltreeRevocations`).
 */
export async function previewSkilltreeRevocations(db: Database, env: SkilltreeEnv, fetcher: Fetcher = fetch) {
  const found = await findSkilltreeRevocations(db, env, fetcher)
  const cfg = await loadSkilltree(db, env)
  const projectName = (id: string) => cfg.projects.find(p => p.projectId === id)?.name || id
  const memberIds = [...new Set(found.revocations.map(r => r.memberId))]
  const msIds = [...new Set(found.revocations.flatMap(r => r.milestoneIds))]
  const callsigns = new Map(memberIds.length ? (await db.select({ id: s.member.id, c: s.member.callsign }).from(s.member).where(inArray(s.member.id, memberIds))).map(m => [m.id, m.c]) : [])
  const msNames = new Map(msIds.length ? (await db.select({ id: s.milestone.id, n: s.milestone.name }).from(s.milestone).where(inArray(s.milestone.id, msIds))).map(m => [m.id, m.n]) : [])
  return {
    checked: found.checked,
    items: found.items,
    errors: found.errors,
    revocations: found.revocations.map(r => ({
      memberId: r.memberId,
      callsign: callsigns.get(r.memberId) ?? 'Unbekannt',
      projectId: r.projectId,
      project: projectName(r.projectId),
      kind: r.kind,
      ref: r.ref,
      name: r.name,
      rule: r.rule,
      milestones: r.milestoneIds.map(id => msNames.get(id) ?? 'Unbekannter Meilenstein'),
    })),
    unknown: found.unknown.map(u => ({ project: projectName(u.projectId), kind: u.kind, ref: u.ref, name: u.name })),
  }
}

/**
 * Bestätigte Rücknahmen austragen. Prüft vorher erneut im LMS: Nur was der Skilltree weiterhin nicht als erreicht
 * meldet, wird entfernt (die Auswahl allein reicht nicht). Danach ist eine angehaltene Massenrücknahme erledigt,
 * soweit sie übernommen wurde.
 */
export async function applySkilltreeRevocations(db: Database, env: SkilltreeEnv, actorId: number, picks: RevocationPick[], fetcher: Fetcher = fetch, now = new Date()) {
  const want = new Set(picks.map(p => `${p.memberId}|${p.projectId}|${p.kind}:${p.ref}`))
  const found = await findSkilltreeRevocations(db, env, fetcher)
  const chosen = found.revocations.filter(r => want.has(`${r.memberId}|${r.projectId}|${r.kind}:${r.ref}`))
  const res = chosen.length ? await revokeLmsItems(db, chosen, now, actorId) : { revoked: 0, members: 0 }
  const prev = await loadRevokeState(db)
  if (prev) {
    const left = found.revocations.length - chosen.length
    await saveRevokeState(db, { ...prev, revoked: prev.revoked + res.revoked, held: prev.held ? left : 0, heldSample: left && prev.held ? prev.heldSample : [] }, actorId)
  }
  return { revoked: res.revoked, members: res.members, skipped: picks.length - chosen.length }
}
