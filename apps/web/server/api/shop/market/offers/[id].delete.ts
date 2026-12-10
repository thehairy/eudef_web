import { requestActorOf } from '../../../../lib/shop-request-body'
import { deleteOffer } from '../../../../lib/shop-market'

/** Eigenes Angebot löschen, solange es keine Aufträge dazu gibt */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  return runService(() => deleteOffer(useDb(), requestActorOf(auth), idParam(event)))
})
