import { featureEnabled } from '../../../lib/feature-flags'
import { listVehicleKinds } from '../../../lib/catalog-vehicles'

/**
 * Fahrzeugarten mit Namen und Platzhalterbild, öffentlich (Briefing-Ansicht, auch für Gäste). Wer sie pflegen darf
 * (Recht + Schalter catalog.vehicle-kinds), bekommt `used` je Art und `canEdit`.
 */
export default defineEventHandler(async (event) => {
  const db = useDb()
  const auth = await getAuth(event)
  let canEdit = false
  if (auth?.state === 'member' && auth.memberId !== null) {
    const m = await requireMember(event)
    canEdit = m.permissions.includes('catalog.edit') && await featureEnabled(db, 'catalog.vehicle-kinds', { id: m.memberId, isSuperuser: m.card.isSuperuser })
  }
  return { kinds: await listVehicleKinds(db, canEdit), canEdit }
})
