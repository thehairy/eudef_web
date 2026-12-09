import { markActive } from '../../../lib/member-activity'

/** „Als aktiv markieren“: Zuletzt aktiv = heute (Recht „Inaktive anschreiben & als aktiv markieren“) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'person.activity')
  return runService(() => markActive(useDb(), actorOf(auth), idParam(event)))
})
