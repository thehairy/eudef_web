import { purgeInterviewRequests } from '../../lib/interviews'
import { purgeFormerMembers, purgeIpAddresses } from '../../lib/privacy'

/**
 * Löschfristen aus der Datenschutzerklärung (täglich 03:30 Uhr, siehe nuxt.config `scheduledTasks`):
 * IP-Adressen nach 90 Tagen, abgelaufene Sitzungen (DS-02), Konto und Akte 12 Monate nach dem Austritt (DS-12), Terminanfragen von Anwärtern nach 90 Tagen.
 */
export default defineTask({
  meta: { name: 'privacy:retention', description: 'IP-Adressen nach 90 Tagen und Ehemalige nach 12 Monaten löschen' },
  run() {
    return withHeartbeat('privacy:retention', async () => {
      const db = useDb()
      const ips = await purgeIpAddresses(db)
      const former = await purgeFormerMembers(db)
      const interviews = await purgeInterviewRequests(db)
      if (ips.loginIps || ips.sessions || ips.sessionIps || former || interviews) {
        console.info(`[privacy:retention] ${ips.loginIps} Login-IPs, ${ips.sessions} Sitzungen, ${ips.sessionIps} Sitzungs-IPs, ${former} Ehemalige, ${interviews} Terminanfragen gelöscht`)
      }
      return { result: { ...ips, former, interviews } }
    })
  },
})
