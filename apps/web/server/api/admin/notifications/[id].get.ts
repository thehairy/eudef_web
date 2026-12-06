import { outstanding } from '../../../lib/notifications'

/** Wer eine Rundnachricht noch nicht gelesen bzw. bestätigt hat (notify.send) */
export default defineEventHandler(async (event) => {
  await requirePermission(event, 'notify.send')
  const id = idParam(event)
  return runService(() => outstanding(useDb(), id))
})
