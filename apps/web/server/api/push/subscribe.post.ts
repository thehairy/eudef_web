import { describeDevice } from '@eudef/domain'
import { SubscriptionInput, subscribe } from '../../lib/push'

/** Push auf diesem Gerät einschalten bzw. das Abo auffrischen (bei jedem Öffnen des Portals) */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const body = await readValidatedBody(event, SubscriptionInput.parse)
  return subscribe(useDb(), auth.memberId, { ...body, label: describeDevice(getHeader(event, 'user-agent')).slice(0, 80) })
})
