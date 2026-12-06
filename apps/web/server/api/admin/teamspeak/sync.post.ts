import { JOBS, runDueJobs } from '../../../lib/jobs'

/** 06.7: Abgleich sofort starten statt auf den nächsten Takt zu warten */
export default defineEventHandler(async (event) => {
  await requirePermission(event, 'teamspeak.manage')
  const [out] = await runDueJobs(await useJobContext(), new Date(), JOBS.filter(j => j.name === 'teamspeak:sync'))
  if (!out) throw createError({ statusCode: 500 })
  if (out.status === 'locked') return { status: 'locked' as const }
  if (out.status === 'error') return { status: 'error' as const, error: out.error }
  return { status: 'ok' as const, result: out.status === 'ok' ? out.result : null }
})
