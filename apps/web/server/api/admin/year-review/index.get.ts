import { loadYearReviewSettings, yearReviewDefaults, yearReviewReach } from '../../../lib/year-review'

/** Adminpanel › Portal › Jahresrückblick: Einstellungen und wie viele Mitglieder einen Rückblick bekämen */
export default defineEventHandler(async (event) => {
  await requireSuperuser(event)
  const db = useDb()
  const settings = await loadYearReviewSettings(db)
  return { settings, defaults: yearReviewDefaults(), reach: await yearReviewReach(db, settings.year, settings.minOperations) }
})
