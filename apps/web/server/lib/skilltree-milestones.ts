/**
 * Skilltree Phase 3: Das LMS hakt Meilensteine im Portal ab. Im Ausbildungscenter bekommt ein Meilenstein optional
 * Projekt + Abzeichen oder Skill aus dem LMS; der Job `skilltree:milestones` (alle 15 Minuten, dazu „Jetzt abgleichen“)
 * prüft die bestätigt verknüpften Konten und trägt Erreichtes einmalig ein. Bedingte Freigaben laufen danach wie
 * beim Abhaken von Hand. Derselbe Lauf holt Skills/Abzeichen, die bedingte Freigaben direkt als Bedingung nutzen (WUN-52).
 */
import { eq, schema as s, type Database } from '@eudef/db'
import { berlinDate } from '@eudef/domain'
import { type Actor, ServiceError } from './member-admin.ts'
import { checkSkilltreeItems, type Fetcher, findSkilltreeMilestones, loadSkilltree, type SkilltreeEnv } from './skilltree.ts'
import { awardSkilltreeMilestones, memberTraining, recordLmsAchievements } from './training.ts'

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
