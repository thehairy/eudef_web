import { fieldsForKind, WISH_KINDS } from '@eudef/domain'
import { myWishes, nextWishKeys } from '../../lib/portal-wishes'
import { loadTicketConfig } from '../../lib/tickets'

/**
 * Eigene Tickets zu „Feedback & Wünsche“ mit Stand, öffentlichem Verlauf und Dateien; dazu die nächsten Nummern und
 * was das Formular aus der Ticket-Konfiguration braucht (Felder mit „Person füllt aus“, Vorlagen, Bereiche).
 */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const db = useDb()
  const [wishes, next, cfg] = await Promise.all([myWishes(db, auth.memberId, githubConfig(event)), nextWishKeys(db), loadTicketConfig(db)])
  const form = {
    fields: Object.fromEntries(WISH_KINDS.map(k => [k, fieldsForKind(cfg, k).filter(f => f.member === 'edit').map(f => ({ id: f.id, name: f.name, type: f.type, options: f.options, required: f.required, help: f.help }))])),
    templates: cfg.templates,
    components: cfg.sys.component.on && cfg.sys.component.member === 'edit' ? cfg.components.filter(c => c.id !== 'dev').map(c => ({ id: c.id, name: c.name })) : [],
  }
  return { wishes, next, form }
})
