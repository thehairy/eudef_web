import { libraryView } from '../../../../lib/shop-library'

/** Bibliothek eines Mitglieds (Recht „Käufe bestätigen und erstatten“) */
export default defineEventHandler(async (event) => {
  await requirePermission(event, 'shop.purchases')
  return libraryView(useDb(), idParam(event))
})
