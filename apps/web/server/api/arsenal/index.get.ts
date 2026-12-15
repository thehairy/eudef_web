import { memberArsenal } from '../../lib/arsenal-roles'

/** 05.3 Arsenal (Schalter arsenal.roles): eigener Rang mit Stufe, eigene Rollen, Arsenale je Rolle mit Inhalten */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  return runService(async () => memberArsenal(useDb(), useArmaEnv(), auth.memberId))
})
