import { resetGlobalBriefingTemplates } from '../../../lib/briefing-templates'

/** Briefing-Vorlagen für alle auf die Vorgaben zurücksetzen */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'slots.templates')
  return resetGlobalBriefingTemplates(useDb(), actorOf(auth))
})
