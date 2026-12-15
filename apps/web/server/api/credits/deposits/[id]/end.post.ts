import { endDeposit } from '../../../../lib/credit-deposits'

/** Eigenes Festgeld vorzeitig auflösen: Zinsen verfallen, je nach Einstellung mit Gebühr */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(id) || id <= 0) throw createError({ statusCode: 400, statusMessage: 'Ungültige ID' })
  return runService(() => endDeposit(useDb(), auth.memberId, id))
})
