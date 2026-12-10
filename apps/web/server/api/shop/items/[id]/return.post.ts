import { returnItem } from '../../../../lib/shop-library'

/** Eigenes Item binnen der Frist zurückgeben */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  return runService(() => returnItem(useDb(), auth.memberId, idParam(event)))
})
