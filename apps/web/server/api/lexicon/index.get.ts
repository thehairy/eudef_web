import { lexiconData } from '../../lib/lexicon'

/** 05 Lexikon & Technik; `canEditGuides` mit „Modset & optionale Mods bearbeiten“ (Bereich Technik) */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  return { ...(await lexiconData(useDb())), canEditGuides: auth.permissions.includes('modset.edit') }
})
