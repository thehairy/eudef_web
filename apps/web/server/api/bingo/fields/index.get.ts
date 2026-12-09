import { bingoPool } from '../../../lib/bingo'

/** Feldpool (Mitspieler und Bingo-Verwaltung) */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  return runService(() => bingoPool(useDb(), viewerOf(auth)))
})
