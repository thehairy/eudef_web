import { endViewAs } from '../../../lib/view-as'

/** 08 Als Mitglied ansehen: „Ansicht beenden“, der einzige ändernde Aufruf, den die Middleware in der Ansicht durchlässt */
export default defineEventHandler(async (event) => {
  const { auth } = await requireViewAsOperator(event)
  return endViewAs(useDb(), auth.session)
})
