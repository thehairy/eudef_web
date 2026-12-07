import { JOBS, runDueJobs } from '../../../lib/jobs'

/** „Jetzt prüfen“: Statusprüfung sofort statt im nächsten Takt */
export default defineEventHandler(async (event) => {
  await requirePermission(event, 'status.manage')
  const [out] = await runDueJobs(await useJobContext(), new Date(), JOBS.filter(j => j.name === 'status:check'))
  if (!out) throw createError({ statusCode: 500 })
  if (out.status === 'locked') return { status: 'locked' as const }
  if (out.status === 'error') return { status: 'error' as const, error: out.error }
  return { status: 'ok' as const }
})
