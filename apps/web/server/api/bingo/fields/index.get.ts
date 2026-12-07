import { bingoPool } from '../../../lib/bingo'

/** Feldpool (Mitspieler und Superuser) */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  return runService(() => bingoPool(useDb(), viewerOf(auth)))
})
