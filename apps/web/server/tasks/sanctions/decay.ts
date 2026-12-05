import { decayOffenses } from '../../lib/sanctions'

/** SA-15: Punkteabbau der Sanktionsmatrix (täglich 03:15 Uhr, siehe nuxt.config `scheduledTasks`); schreibt je abgebautem Vergehen einen Akteneintrag */
export default defineTask({
  meta: { name: 'sanctions:decay', description: 'Abgebaute Sanktionspunkte in der Dienstakte vermerken' },
  async run() {
    const n = await decayOffenses(useDb())
    if (n) console.info(`[sanctions:decay] ${n} Vergehen vollständig abgebaut`)
    return { result: n }
  },
})
