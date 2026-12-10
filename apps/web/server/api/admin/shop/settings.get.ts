import { loadShopSettings } from '../../../lib/shop'
import { loadRanks } from '../../../lib/people'

/** Shop-Einstellungen (Shop ab Rang, Steam, Erinnerungen, Erstattungsstaffel); lesen mit „Katalog verwalten“ */
export default defineEventHandler(async (event) => {
  await requirePermission(event, 'shop.catalog')
  const db = useDb()
  const [settings, ranks] = await Promise.all([loadShopSettings(db), loadRanks(db)])
  return { settings, ranks: ranks.list.map(r => ({ id: r.id, name: r.name, track: r.trackName })) }
})
