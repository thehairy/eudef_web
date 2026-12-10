/**
 * Shop-Nachrichten an ein Mitglied: immer die Glocke, zusätzlich die Discord-Nachricht „Shop“ (Adminpanel › Verbindungen ›
 * Discord › Nachrichten, Gruppe Persönlich, Standard aus). Die Discord-Nachricht geht nur raus, wenn die Glocke neu war
 * (gleicher dedupeKey = schon gemeldet), und ein Discord-Fehler lässt die Aktion im Shop nie scheitern.
 */
import { siteUrlFromEnv } from './discord-messages.ts'
import { notifyMembers } from './notifications.ts'
import type { Db } from './people.ts'
import { notifyPerson } from './personnel-messages.ts'

export async function shopNotify(db: Db, memberIds: readonly number[], msg: { title: string, body: string, link: string, dedupeKey?: string }, now = new Date()) {
  const id = await notifyMembers(db, memberIds, msg, now)
  if (id == null) return null
  // Ohne Adresse des Portals fällt die Zeile mit {link} weg
  const site = siteUrlFromEnv()
  const link = site ? `${site}${msg.link}` : ''
  for (const memberId of new Set(memberIds)) {
    try {
      await notifyPerson(db, 'person.shop', memberId, { titel: msg.title, text: msg.body, link }, now)
    }
    catch {
      // Discord ist Zusatz; die Glocke ist schon zugestellt
    }
  }
  return id
}
