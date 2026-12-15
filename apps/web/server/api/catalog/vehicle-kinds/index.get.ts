import { listVehicleKinds } from '../../../lib/catalog-vehicles'

/**
 * Fahrzeugarten mit Namen und Platzhalterbild, öffentlich (Briefing-Ansicht, auch für Gäste). Wer sie pflegen darf
 * (Recht „Katalog bearbeiten“), bekommt `used` je Art und `canEdit`.
 */
export default defineEventHandler(async (event) => {
  const db = useDb()
  const auth = await getAuth(event)
  let canEdit = false
  if (auth?.state === 'member' && auth.memberId !== null) {
    const m = await requireMember(event)
    canEdit = m.permissions.includes('catalog.edit')
  }
  return { kinds: await listVehicleKinds(db, canEdit), canEdit }
})
