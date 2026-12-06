import { loadWelcome, sentList } from '../../../lib/notifications'

/** Versendete Rundnachrichten mit Lese- und Bestätigungszählern, dazu die Willkommensvorlage (notify.send) */
export default defineEventHandler(async (event) => {
  await requirePermission(event, 'notify.send')
  const db = useDb()
  const [sent, welcome] = await Promise.all([sentList(db), loadWelcome(db)])
  return { sent, welcome }
})
