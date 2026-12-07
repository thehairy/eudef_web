import { JOBS, runDueJobs } from '../../../../lib/jobs'

/** Ausbildungscenter: Skilltree-Meldungen jetzt schicken statt auf den nächsten Lauf (alle 5 Minuten) zu warten */
export default defineEventHandler(async (event) => {
  await requirePermission(event, 'slots.templates')
  const job = JOBS.filter(j => j.name === 'skilltree:reports').map(j => ({ ...j, everyMs: undefined }))
  const [out] = await runDueJobs(await useJobContext(), new Date(), job)
  if (!out) throw createError({ statusCode: 500 })
  if (out.status === 'locked') return { status: 'locked' as const }
  if (out.status === 'error') return { status: 'error' as const, error: out.error }
  return { status: 'ok' as const, result: out.status === 'ok' ? out.result as { checked: number, sent: number, approval: number, errors: number, deferred: number } | null : null }
})
