import { reconcileCredits, syncSlotHolds } from '../../../lib/credits-sources'

/** Jetzt abrechnen: Konten eröffnen, Einsätze gegen den Soll-Stand buchen, Slot-Gebühren nachziehen (nur Superuser) */
export default defineEventHandler(async (event) => {
  await requireSuperuser(event)
  const db = useDb()
  return runService(async () => {
    const holds = await syncSlotHolds(db)
    const res = await reconcileCredits(db)
    return { ...res, holdsPlaced: holds.placed, holdsReleased: holds.released }
  })
})
