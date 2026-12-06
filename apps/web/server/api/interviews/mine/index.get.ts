import { candidateView } from '../../../lib/interviews'

/** Freischaltungsseite: eigene Terminanfrage und freie Termine (Kennenlernen & Techcheck) */
export default defineEventHandler(async (event) => {
  const auth = await requireAuth(event, ['guest', 'claim_pending', 'locked'])
  return candidateView(useDb(), auth.discordId)
})
