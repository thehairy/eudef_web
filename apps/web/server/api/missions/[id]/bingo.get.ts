import { bingoState } from '../../../lib/bingo'

/** Reiter „Bingo“ der Einsatzseite: Karte, Mitspieler, Meldungen (nur Mitspieler) */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  return runService(() => bingoState(useDb(), idParam(event), viewerOf(auth), new Date(), { readOnly: !!auth.viewAs }))
})
