import { deleteBingoField } from '../../../lib/bingo'

/** Feld löschen: wer es vorgeschlagen hat, wer genannt ist, Superuser */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  return runService(() => deleteBingoField(useDb(), viewerOf(auth), idParam(event)))
})
