import { z } from 'zod'
import { endLeave } from '../../../lib/member-admin'

const Body = z.object({ returnOn: z.iso.date() })

/** Bestätigten Urlaub zurücknehmen oder vorzeitig beenden: eigene Person oder Recht person.leave */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const { returnOn } = await readValidatedBody(event, Body.parse)
  const result = await runService(() => endLeave(useDb(), actorOf(auth), idParam(event), returnOn, { manage: auth.permissions.includes('person.leave') }))
  return { result }
})
