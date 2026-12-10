import { catalogAdmin } from '../../../../lib/shop'

/** Adminpanel › Shop › Katalog: alle Produkte und Tags (Recht „Katalog verwalten“) */
export default defineEventHandler(async (event) => {
  await requirePermission(event, 'shop.catalog')
  return catalogAdmin(useDb())
})
