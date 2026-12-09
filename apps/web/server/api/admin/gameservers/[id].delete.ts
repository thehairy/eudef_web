import { deleteGameserver } from '../../../lib/gameservers'

/** Server löschen – Missionen damit spielen danach auf dem Standard-Server */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  return runService(() => deleteGameserver(useDb(), actorOf(auth), idParam(event)))
})
