import { bingoManageState } from '../../../lib/bingo'

/** Reiter „Bingo“ › Abhakungen verwalten: alle Karten mit Abhakungen (Superuser und Recht bingo.manage) */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  if (auth.viewAs) throw createError({ statusCode: 403, statusMessage: 'In „Als Mitglied ansehen“ nur lesen' })
  return runService(() => bingoManageState(useDb(), idParam(event), viewerOf(auth)))
})
