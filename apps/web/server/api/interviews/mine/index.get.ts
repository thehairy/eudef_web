import { candidateView, notifyNoSlots } from '../../../lib/interviews'

/**
 * Freischaltungsseite: eigene Terminanfrage und freie Termine (Kennenlernen & Techcheck).
 * Ist kein Termin frei, bekommen die Prüfer eine Nachricht (höchstens einmal am Tag je Anwärter).
 */
export default defineEventHandler(async (event) => {
  const auth = await requireAuth(event, ['guest', 'claim_pending', 'locked'])
  const db = useDb()
  const view = await candidateView(db, auth.discordId)
  const noSlots = !view.request?.active && !view.slots.length
  const prueferInformiert = noSlots ? await notifyNoSlots(db, { discordId: auth.discordId, discordName: auth.discord?.name ?? '' }) : false
  return { ...view, prueferInformiert }
})
