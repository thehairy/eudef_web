import { matrixFormData, matrixProposal, mayOpenMatrix } from '../../../../lib/sanctions'

/** Formular „Sanktion nach Matrix“; mit ?offense= die vorgeschlagene Stufe (DO-19, SA-17). Nur mit Ebene, als Zeus oder mit Einsicht. */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const db = useDb()
  const id = idParam(event)
  if (!(await mayOpenMatrix(db, viewerOf(auth)))) throw createError({ statusCode: 403, statusMessage: 'Fehlende Berechtigung' })
  const q = getQuery(event)
  if (q.offense) {
    const ref = String(q.ref ?? '')
    return runService(() => matrixProposal(db, viewerOf(auth), id, Number(q.offense), {
      missionId: ref.startsWith('m:') ? Number(ref.slice(2)) : null,
      operationId: ref.startsWith('o:') ? Number(ref.slice(2)) : null,
    }))
  }
  return matrixFormData(db, viewerOf(auth), id)
})
