import { missionSkillData } from '../../../lib/skilltree-missions'

/** Ausbildungsmission, Reiter AAR: LMS-Skills, Teilnehmer und wer bestanden hat (Skilltree Phase 4) */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  return runService(() => missionSkillData(useDb(), useSkilltreeEnv(), viewerOf(auth), idParam(event)))
})
