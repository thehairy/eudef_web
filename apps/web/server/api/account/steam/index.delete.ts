import { unlinkSteam } from '../../../lib/steam-link'

/** Konto: Steam-Verknüpfung lösen; Rang und Rang_Zahl dieser SteamID setzt der Arsenal-Abgleich auf leer und 0 */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  return unlinkSteam(useDb(), auth.memberId, auth.memberId)
})
