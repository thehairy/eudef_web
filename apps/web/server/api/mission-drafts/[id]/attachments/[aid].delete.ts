import { removeDraftAttachment } from '../../../../lib/briefing-attachments'

/** Briefing-Anlage aus dem eigenen Entwurf entfernen (WUN-45) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'mission.create')
  await runService(() => removeDraftAttachment(useDb(), auth.memberId, idParam(event), idParam(event, 'aid')))
  return { ok: true }
})
