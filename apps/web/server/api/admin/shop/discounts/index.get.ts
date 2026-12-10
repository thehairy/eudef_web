import { discountsAdmin } from '../../../../lib/shop-discounts'

/** Adminpanel › Shop › Aktionen & Gutscheine (nur Superuser): Events, Aktionen, Gutscheine mit Einlösungen */
export default defineEventHandler(async (event) => {
  await requireSuperuser(event)
  return discountsAdmin(useDb())
})
