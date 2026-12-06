import { z } from 'zod'
import { saveGlobalBriefingTemplates } from '../../../lib/briefing-templates'

// Die Form prüft normalizeBriefingTemplates; hier nur Grenzen gegen übergroße Anfragen
const Body = z.object({ templates: z.object({ blocks: z.array(z.unknown()).max(200), phases: z.array(z.unknown()).max(50) }) })

/** Briefing-Textbausteine und Phasen-Vorlagen für alle speichern */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'slots.templates')
  const body = await readValidatedBody(event, Body.parse)
  return saveGlobalBriefingTemplates(useDb(), actorOf(auth), body.templates)
})
