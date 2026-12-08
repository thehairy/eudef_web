import { viewAsRequestKind, viewAsWriteMessage } from '@eudef/domain'

/**
 * Entwicklerportal › 08 Als Mitglied ansehen: nur lesen, zentral für alle Anfragen. Läuft in der Sitzung eine Ansicht,
 * lehnt der Server alles Ändernde ab (jede Methode außer GET/HEAD/OPTIONS, dazu GETs mit Nebenwirkung wie der
 * Discord-Login), ausgenommen „Ansicht beenden“. Lesende Anfragen kosten hier nichts (keine Datenbank); die Sitzung
 * wird nur nachgeschlagen, wenn etwas schreiben will. Regeln in @eudef/domain view-as.ts.
 */
export default defineEventHandler(async (event) => {
  if (!getCookie(event, SESSION_COOKIE)) return
  const kind = viewAsRequestKind(event.method, event.path)
  if (kind !== 'write') return
  const auth = await getAuth(event)
  if (!auth?.viewAs) return
  const message = viewAsWriteMessage(auth.viewAs.callsign)
  throw createError({ statusCode: 403, statusMessage: 'Nur lesen', message, data: { message, confirm: null, viewAs: true } })
})
