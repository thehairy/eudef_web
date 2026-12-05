import { aarForm } from '../../../lib/aar'

/** Daten für das AAR-Formular (AA-26) */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const data = await aarForm(useDb(), idParam(event), viewerOf(auth))
  if (!data) throw createError({ statusCode: 404, statusMessage: 'Mission nicht gefunden' })
  return data
})
