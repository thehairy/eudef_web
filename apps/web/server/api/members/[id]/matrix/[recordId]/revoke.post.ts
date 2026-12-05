import { revokeOffense } from '../../../../../lib/sanctions'

/** Vergehen zurücknehmen (SA-18 bis SA-20): Ebene der Stufe nötig, nie bei sich selbst */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'person.sanctions')
  const db = useDb()
  await runService(() => db.transaction(tx => revokeOffense(tx, viewerOf(auth), idParam(event), idParam(event, 'recordId'))))
  return { ok: true }
})
