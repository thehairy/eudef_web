import { loadGlobalBriefingTemplates, loadOwnBriefingTemplates } from '../../lib/briefing-templates'

/** Briefing-Textbausteine und Phasen-Vorlagen für den Editor: für alle + eigene */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const db = useDb()
  const [global, own] = await Promise.all([loadGlobalBriefingTemplates(db), loadOwnBriefingTemplates(db, auth.memberId)])
  return { global: global.templates, own, canEditGlobal: auth.permissions.includes('slots.templates') }
})
