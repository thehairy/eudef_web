import { loadStatusSettings } from '../../lib/status/settings'
import { statusPage } from '../../lib/status/views'

/** Öffentliche Statusseite /status: nur wenn im Adminpanel eingeschaltet; ohne Adressen, Namen und Fehlertexte */
export default defineEventHandler(async (event) => {
  const db = useDb()
  const st = await loadStatusSettings(db)
  if (!st.public) throw createError({ statusCode: 404, statusMessage: 'Die Statusseite ist nicht öffentlich.' })
  setHeader(event, 'cache-control', 'public, max-age=30')
  return statusPage(db, 'public')
})
