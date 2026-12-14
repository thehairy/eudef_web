import { z } from 'zod'
import { saveOwnBriefingTemplates } from '../../lib/briefing-templates'

// Die Form prüft normalizeBriefingTemplates; hier nur Grenzen gegen übergroße Anfragen
const Body = z.object({ templates: z.object({ blocks: z.array(z.unknown()).max(200), phases: z.array(z.unknown()).max(50), layouts: z.array(z.unknown()).max(30).optional(), layoutDefaults: z.record(z.string(), z.unknown()).optional() }) })

/** Eigene Briefing-Textbausteine und Phasen-Vorlagen speichern (nur für einen selbst sichtbar) */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const body = await readValidatedBody(event, Body.parse)
  return { templates: await saveOwnBriefingTemplates(useDb(), auth.memberId, body.templates) }
})
