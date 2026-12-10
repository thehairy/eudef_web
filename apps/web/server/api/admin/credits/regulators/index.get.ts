import { regulatorsView } from '../../../../lib/credit-regulators'

/** Regler-Panel: Einstellungen, Gebühren, Index, Vorschau des Monatsabschlusses, Produkte, Verlauf, Vorschläge (nur Superuser) */
export default defineEventHandler(async (event) => {
  await requireSuperuser(event)
  return regulatorsView(useDb())
})
