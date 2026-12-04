import { rightsData } from '../../lib/rights'

/** 06 Rechte (AD-01), nur Superuser */
export default defineEventHandler(async (event) => {
  await requireSuperuser(event)
  return rightsData(useDb())
})
