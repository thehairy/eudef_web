import { z } from 'zod'
import { setMyBingo } from '../../lib/bingo'

const Body = z.object({ joined: z.boolean(), notify: z.boolean() }).partial().strict()

/** Bingo an/aus (aus = raus aus allen Runden, Felder über mich verschwinden) und Glocke bei Bingo */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const body = await readValidatedBody(event, Body.parse)
  return runService(() => setMyBingo(useDb(), auth.memberId, body))
})
