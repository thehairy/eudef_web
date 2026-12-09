import { saveTicketConfig } from '../../../lib/tickets'

/** 09 Tickets › Konfiguration speichern: Felder, Stände, Komponenten, Labels, Regeln, Vorlagen, Presets, Filter (nur Superuser) */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  const body = await readBody(event)
  return runService(() => saveTicketConfig(useDb(), actorOf(auth), body))
})
