import { createNotice, NoticeInput } from '../../../../lib/status/notices'

export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'status.manage')
  const body = await readValidatedBody(event, NoticeInput.parse)
  return runService(() => createNotice(useDb(), actorOf(auth), body))
})
