import { viewAsPreview } from '../../../lib/view-as'

/** 08 Als Mitglied ansehen: „Was <Rufname> sieht“ (Rang, Posten, Rechte, Adminpanel), bevor die Ansicht startet */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  return runService(() => viewAsPreview(useDb(), { ...actorOf(auth), isSuperuser: auth.card.isSuperuser }, idParam(event)))
})
