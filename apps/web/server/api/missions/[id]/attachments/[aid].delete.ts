import { removeAttachment } from '../../../../lib/briefing-attachments'

/** Briefing-Anlage entfernen (ME-33) */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  await runService(() => removeAttachment(useDb(), viewerOf(auth), idParam(event), idParam(event, 'aid')))
  return { ok: true }
})
