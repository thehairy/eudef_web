import { renewItem } from '../../../../lib/shop-library'

/** Eigenes Abo jetzt verlängern */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  return runService(() => renewItem(useDb(), auth.memberId, idParam(event)))
})
