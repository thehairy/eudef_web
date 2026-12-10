import { creditStats } from '../../../lib/credit-rules'

/** Grundstatistik: Umlauf, Mittelwert und Median, Zu- und Abfluss je Quelle und Monat (nur Superuser) */
export default defineEventHandler(async (event) => {
  await requireSuperuser(event)
  return creditStats(useDb())
})
