import { loadPortalNavSettings } from '../../../lib/portal-nav'

/** Adminpanel › Portal & Rechte › Navigation: gespeicherte Abweichungen von der Navigation im Code */
export default defineEventHandler(async (event) => {
  await requireSuperuser(event)
  return { settings: await loadPortalNavSettings(useDb()) }
})
