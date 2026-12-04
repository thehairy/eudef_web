import { takeOver } from '../../../lib/member-admin'

/** „In die Mannschaft übernehmen“ (MG-09) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'member.onboard')
  await runService(() => takeOver(useDb(), actorOf(auth), idParam(event)))
  return { ok: true }
})
