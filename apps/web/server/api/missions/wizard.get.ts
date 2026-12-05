import { wizardData } from '../../lib/mission-create'

/** Auswahllisten für „Neue Mission“ und den Slot-Editor */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  return wizardData(useDb(), viewerOf(auth))
})
