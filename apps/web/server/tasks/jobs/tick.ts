import { runTick } from '../../lib/jobs'

/**
 * Takt der Hintergrund-Jobs (jede Minute, siehe nuxt.config `scheduledTasks` und server/lib/jobs.ts).
 * Auf dem Webhosting kommt der Takt zusätzlich per Cron über /api/cron/tick.
 */
export default defineTask({
  meta: { name: 'jobs:tick', description: 'Fällige Hintergrund-Jobs ausführen' },
  async run() {
    return { result: await runTick(await useJobContext(), 'task') }
  },
})
