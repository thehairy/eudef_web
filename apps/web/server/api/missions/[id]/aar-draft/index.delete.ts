import { deleteAarDraft } from '../../../../lib/aar'

/** AAR-Zwischenstand verwerfen (WUN-46) */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  await runService(() => deleteAarDraft(useDb(), viewerOf(auth), idParam(event)))
  return { ok: true }
})
