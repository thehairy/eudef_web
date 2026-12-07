import { JOBS, runDueJobs } from '../lib/jobs'
import { setPushKicker } from '../lib/push'

/**
 * Neue Benachrichtigung → Push sofort verschicken statt erst beim nächsten Minutentakt. Läuft über dieselbe Sperre wie
 * der Takt (job_run), also nie doppelt; was dabei liegen bleibt, holt der Takt nach.
 */
export default defineNitroPlugin(() => {
  const job = JOBS.find(j => j.name === 'push:send')
  if (!job) return
  setPushKicker(() => {
    void useJobContext()
      .then(ctx => runDueJobs(ctx, new Date(), [job]))
      .catch(e => console.warn(`[push:send] Anstoß fehlgeschlagen: ${(e as Error).message}`))
  })
})
