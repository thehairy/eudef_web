import { z } from 'zod'
import { setActivityExempt } from '../../../lib/member-activity'

const Body = z.object({ exempt: z.boolean(), reason: z.string().max(255).default('') })

/** Von der Aktivitätsprüfung ausklammern oder wieder einbeziehen (Recht „Inaktive anschreiben & als aktiv markieren“) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'person.activity')
  const body = await readValidatedBody(event, Body.parse)
  return runService(() => setActivityExempt(useDb(), actorOf(auth), idParam(event), body.exempt, body.reason))
})
