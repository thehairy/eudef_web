import { BINGO_TEXT_MAX } from '@eudef/domain'
import { z } from 'zod'
import { addBingoField } from '../../../lib/bingo'

const Body = z.object({ text: z.string().max(BINGO_TEXT_MAX + 20), subjectId: z.number().int().positive().nullable(), portal: z.boolean().optional() })

/** Feld vorschlagen; über eine Person nur, wenn sie selbst mitspielt. `portal`: Bingo-Verwaltung legt im Adminpanel an */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const body = await readValidatedBody(event, Body.parse)
  return runService(() => addBingoField(useDb(), viewerOf(auth), body))
})
