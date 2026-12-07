import { BINGO_TEXT_MAX } from '@eudef/domain'
import { z } from 'zod'
import { updateBingoField } from '../../../lib/bingo'

const Body = z.object({ text: z.string().max(BINGO_TEXT_MAX + 20), subjectId: z.number().int().positive().nullable() })

/** Feld bearbeiten: wer es vorgeschlagen hat, wer genannt ist, Superuser; gesperrt, solange es in einer laufenden Runde liegt */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const body = await readValidatedBody(event, Body.parse)
  return runService(() => updateBingoField(useDb(), viewerOf(auth), idParam(event), body))
})
