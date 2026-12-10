import { libraryView } from '../../lib/shop-library'

/** 08.1 Meine Bibliothek › Items: eigene Käufe mit Stand */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  return libraryView(useDb(), auth.memberId)
})
