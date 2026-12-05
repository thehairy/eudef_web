import { removeInsignia } from '../../../../lib/rank-admin'

/** Hochgeladenes Rangabzeichen entfernen (AD-14); danach gilt wieder das mitgelieferte Abzeichen, falls es eins gibt */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'ranks.edit')
  await runService(() => removeInsignia(useDb(), actorOf(auth), idParam(event)))
  return { ok: true }
})
