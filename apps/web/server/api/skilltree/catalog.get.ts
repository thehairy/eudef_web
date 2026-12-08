import { skilltreeCatalog } from '../../lib/skilltree'

/** Skills je Skilltree-Projekt zum Auswählen an einer Ausbildungsmission (nur Namen, keine Personendaten) */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const res = await runService(() => skilltreeCatalog(useDb(), useSkilltreeEnv(), auth.memberId))
  return { projects: res.projects.map(p => ({ projectId: p.projectId, name: p.name, areaId: p.areaId, skills: p.skills, error: p.error })) }
})
