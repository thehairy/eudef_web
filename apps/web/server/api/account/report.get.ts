import { privacyReport } from '../../lib/privacy'

/** DSGVO-Auskunft zum eigenen Konto (DS-03), auch für Entlassene */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event, ['member', 'discharged'])
  setResponseHeader(event, 'Cache-Control', 'no-store')
  return runService(() => privacyReport(useDb(), auth.memberId))
})
