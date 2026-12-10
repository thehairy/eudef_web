import { NewRequestBody } from '../../../lib/shop-request-body'
import { createRequest } from '../../../lib/shop-requests'

/** Individuelles Item oder Dienstleistung anfragen */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const body = await readValidatedBody(event, NewRequestBody.parse)
  return runService(() => createRequest(useDb(), auth.memberId, body))
})
