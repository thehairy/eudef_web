import { evaluateMilestones } from '../../../lib/credit-rules'
import { reconcileCredits, syncSlotHolds } from '../../../lib/credits-sources'

/** Jetzt abrechnen: Konten eröffnen, Einsätze gegen den Soll-Stand buchen, Slot-Gebühren und Meilensteine nachziehen (nur Superuser) */
export default defineEventHandler(async (event) => {
  await requireSuperuser(event)
  const db = useDb()
  return runService(async () => {
    const holds = await syncSlotHolds(db)
    const res = await reconcileCredits(db)
    const ms = await evaluateMilestones(db)
    return { ...res, holdsPlaced: holds.placed, holdsReleased: holds.released, milestones: ms.paid, milestoneSum: ms.sum }
  })
})
