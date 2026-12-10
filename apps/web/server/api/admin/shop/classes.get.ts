import { z } from 'zod'
import { armaPool, loadArsenalSettings } from '../../../lib/arma-sync'
import { listClassRows } from '../../../lib/arsenal-tables'

const Query = z.object({ q: z.string().trim().min(2).max(64) })

/**
 * Klassennamen-Suche in den Waffenklassen-Tabellen der Arma-DB fürs Produktformular (Recht „Katalog verwalten“).
 * Ohne Verbindung eine leere Liste: Klassennamen lassen sich immer auch frei eintragen.
 */
export default defineEventHandler(async (event) => {
  await requirePermission(event, 'shop.catalog')
  const { q } = await getValidatedQuery(event, Query.parse)
  const db = useDb()
  const settings = await loadArsenalSettings(db)
  const pool = await armaPool(db, useArmaEnv(), settings)
  if (!pool) return { connected: false, rows: [] }
  try {
    const res = await listClassRows(db, { settings, pool }, null, { q })
    return { connected: true, rows: res.rows.slice(0, 50).map(r => ({ klassenname: r.klassenname, bezeichnung: r.bezeichnung, key: r.key, stufe: r.stufe })) }
  }
  catch {
    return { connected: false, rows: [] }
  }
})
