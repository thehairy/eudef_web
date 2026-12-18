import { JOBS, runDueJobs } from '../../../../lib/jobs'

/**
 * Ausbildungscenter bzw. Verbindungen › Skilltree: Meilensteine und Skilltree-Bedingungen der Freigabe-Regeln jetzt
 * abgleichen statt auf den nächsten Lauf (alle 15 Minuten) zu warten
 */
export default defineEventHandler(async (event) => {
  await requireAnyPermission(event, ['slots.templates', 'training.milestones', 'skilltree.manage'])
  const job = JOBS.filter(j => j.name === 'skilltree:milestones').map(j => ({ ...j, everyMs: undefined }))
  const [out] = await runDueJobs(await useJobContext(), new Date(), job)
  if (!out) throw createError({ statusCode: 500 })
  if (out.status === 'locked') return { status: 'locked' as const }
  if (out.status === 'error') return { status: 'error' as const, error: out.error }
  return { status: 'ok' as const, result: out.status === 'ok' ? out.result as { checked: number, errors: number, awarded: number, members: number, granted: number, skills: number } : null }
})
