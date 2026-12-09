import { steamProfileUrl } from '@eudef/domain'
import { mySteam } from '../../../lib/steam-link'

/** Konto: Stand der eigenen Steam-Verknüpfung (hinter dem Feature-Schalter shop.arsenal) */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const link = await mySteam(useDb(), auth.memberId)
  return { link: link && { ...link, profileUrl: steamProfileUrl(link.steamId) } }
})
