import { creditStats } from '../../../lib/credit-rules'
import { extendedCreditStats } from '../../../lib/credit-stats'

/**
 * Statistik (nur Superuser): Umlauf, Mittelwert und Median, Zu- und Abfluss je Quelle und Monat; seit Paket 6 dazu
 * Verteilung, meistgekaufte Produkte, Umsatz nach Bereich, Inflationsindex und Preisänderungen (`extra`).
 */
export default defineEventHandler(async (event) => {
  await requireSuperuser(event)
  const db = useDb()
  const [base, extra] = await Promise.all([creditStats(db), extendedCreditStats(db)])
  return { ...base, extra }
})
