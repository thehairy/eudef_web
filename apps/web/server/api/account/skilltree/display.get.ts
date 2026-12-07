import { skilltreeDisplay } from '../../../lib/skilltree'

/** 05.2 › Lernansicht: LMS-Adresse und Projekte, die das Mitglied eingebettet öffnen kann */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  return skilltreeDisplay(useDb(), useSkilltreeEnv(), auth.memberId)
})
