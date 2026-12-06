import { loadGlobalBriefingTemplates } from '../../../lib/briefing-templates'

/** Briefing-Textbausteine und Phasen-Vorlagen für alle */
export default defineEventHandler(async (event) => {
  await requirePermission(event, 'slots.templates')
  return loadGlobalBriefingTemplates(useDb())
})
