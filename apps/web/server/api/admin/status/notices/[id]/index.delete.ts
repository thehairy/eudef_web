import { deleteNotice } from '../../../../../lib/status/notices'

export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'status.manage')
  return runService(() => deleteNotice(useDb(), actorOf(auth), idParam(event)))
})
