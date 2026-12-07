import { statusSummary } from '../../lib/status/views'

/** Kurzfassung für Dashboard („Jetzt“) und 05 Lexikon & Technik */
export default defineEventHandler(async (event) => {
  await requireMember(event)
  setHeader(event, 'cache-control', 'no-store')
  return statusSummary(useDb())
})
