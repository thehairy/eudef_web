import { autoAssignDue } from '../../lib/mission-actions'

/** MI-25: Zufallsverteilung zum Missionsbeginn (läuft jede Minute, siehe nuxt.config `scheduledTasks`) */
export default defineTask({
  meta: { name: 'missions:autoassign', description: 'Alle „Ja“ ohne Slot zum Missionsbeginn verteilen' },
  run() {
    return withHeartbeat('missions:autoassign', async () => {
      const result = await autoAssignDue(useDb())
      for (const r of result) console.info(`[missions:autoassign] Mission ${r.missionId}: ${r.placed} verteilt, ${r.left} ohne passenden Slot`)
      return { result }
    })
  },
})
