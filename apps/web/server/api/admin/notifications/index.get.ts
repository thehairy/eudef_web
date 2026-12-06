import { audienceOptions, loadWelcome, sentList } from '../../../lib/notifications'

/** Versendete Rundnachrichten mit Lese- und Bestätigungszählern, dazu die Willkommensvorlage und die Auswahllisten für Empfänger (notify.send) */
export default defineEventHandler(async (event) => {
  await requirePermission(event, 'notify.send')
  const db = useDb()
  const [sent, welcome, options] = await Promise.all([sentList(db), loadWelcome(db), audienceOptions(db)])
  return { sent, welcome, options }
})
