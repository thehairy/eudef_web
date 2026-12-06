import { removeMapImage } from '../../../../../lib/mission-admin'

/** 06.3 Kartenbild entfernen: danach wieder das erzeugte Motiv nach Gelände */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'catalog.edit')
  await runService(() => removeMapImage(useDb(), actorOf(auth), idParam(event)))
  return { ok: true }
})
