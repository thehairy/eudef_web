import { NoticeInput, updateNotice } from '../../../../../lib/status/notices'

export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'status.manage')
  const body = await readValidatedBody(event, NoticeInput.parse)
  return runService(() => updateNotice(useDb(), actorOf(auth), idParam(event), body))
})
