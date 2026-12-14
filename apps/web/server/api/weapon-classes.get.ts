import { weaponClassList } from '../lib/weapon-classes'

/**
 * Waffenklassen für Limitierungen (Shop, Anfragen, Marktplatz, Spieler-Items): feste zehn oder aus der Arma-DB (neue
 * Struktur). Bewusst nicht unter /api/shop, damit kein Shop-Schalter sie sperrt.
 */
export default defineEventHandler(async (event) => {
  await requireMember(event)
  return runService(() => weaponClassList(useDb(), useArmaEnv()))
})
