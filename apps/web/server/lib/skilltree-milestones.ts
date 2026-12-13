/**
 * Skilltree Phase 3: Das LMS hakt Meilensteine im Portal ab. Im Ausbildungscenter bekommt ein Meilenstein optional
 * Projekt + Abzeichen oder Skill aus dem LMS; der Job `skilltree:milestones` (alle 15 Minuten, dazu „Jetzt abgleichen“)
 * prüft die bestätigt verknüpften Konten und trägt Erreichtes einmalig ein. Bedingte Freigaben laufen danach wie
 * beim Abhaken von Hand. Derselbe Lauf holt Skills/Abzeichen, die bedingte Freigaben direkt als Bedingung nutzen (WUN-52).
 */
import { eq, schema as s, type Database } from '@eudef/db'
import { type Actor, ServiceError } from './member-admin.ts'
import { type Fetcher, findSkilltreeMilestones, loadSkilltree, type SkilltreeEnv } from './skilltree.ts'
import { awardSkilltreeMilestones, recordLmsAchievements } from './training.ts'

export async function runSkilltreeMilestones(db: Database, env: SkilltreeEnv, fetcher: Fetcher = fetch, now = new Date()) {
  const found = await findSkilltreeMilestones(db, env, fetcher)
  const res = found.awards.length ? await awardSkilltreeMilestones(db, found.awards, now) : { awarded: 0, members: 0, granted: 0 }
  // Skills/Abzeichen als direkte Bedingung (WUN-52); Freigaben danach wie bei Meilensteinen
  const lms = found.achievements.length ? await recordLmsAchievements(db, found.achievements, now) : { skills: 0, granted: 0 }
  return { checked: found.checked, errors: found.errors, ...res, skills: lms.skills, granted: res.granted + lms.granted }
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
