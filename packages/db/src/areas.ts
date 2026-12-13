/*
 * Bereich je Tabelle, abgeleitet aus der Schema-Datei, in der sie steht (Entwicklerportal › 06 Datenbank: Tabellenliste
 * und Schema nach Bereichen). Neue Tabellen landen so ohne Pflege im richtigen Bereich; was in keiner Datei steht
 * (__drizzle_migrations, Fremdes), zählt zu „Sonstiges“.
 */
import { getTableName, is } from 'drizzle-orm'
import { MySqlTable } from 'drizzle-orm/mysql-core'
import * as account from './schema/account.ts'
import * as bingo from './schema/bingo.ts'
import * as catalog from './schema/catalog.ts'
import * as changelog from './schema/changelog.ts'
import * as clanWish from './schema/clan-wish.ts'
import * as dev from './schema/dev.ts'
import * as discord from './schema/discord.ts'
import * as feedback from './schema/feedback.ts'
import * as gallery from './schema/gallery.ts'
import * as github from './schema/github.ts'
import * as interview from './schema/interview.ts'
import * as landing from './schema/landing.ts'
import * as member from './schema/member.ts'
import * as mission from './schema/mission.ts'
import * as missionPlan from './schema/mission-plan.ts'
import * as notification from './schema/notification.ts'
import * as operation from './schema/operation.ts'
import * as organisation from './schema/organisation.ts'
import * as permission from './schema/permission.ts'
import * as role from './schema/role.ts'
import * as sanction from './schema/sanction.ts'
import * as slotlist from './schema/slotlist.ts'
import * as status from './schema/status.ts'
import * as system from './schema/system.ts'
import * as training from './schema/training.ts'
import * as wish from './schema/wish.ts'

const FILES: readonly [label: string, mod: Record<string, unknown>][] = [
  ['Konto & Anmeldung', account],
  ['Bingo', bingo],
  ['Katalog & Modset', catalog],
  ['Changelog', changelog],
  ['Wunschwand', clanWish],
  ['Entwickler', dev],
  ['Discord', discord],
  ['Feedback & AAR-Fragen', feedback],
  ['Galerie', gallery],
  ['GitHub', github],
  ['Gespräche', interview],
  ['Startseite', landing],
  ['Mitglieder & Akten', member],
  ['Missionen', mission],
  ['Missionsvorplanung', missionPlan],
  ['Benachrichtigungen', notification],
  ['Einsätze & Stunden', operation],
  ['Organisation', organisation],
  ['Rechte', permission],
  ['Rollen & Freigaben', role],
  ['Sanktionen', sanction],
  ['Slotliste', slotlist],
  ['Serverstatus', status],
  ['System', system],
  ['Ausbildung', training],
  ['Wünsche', wish],
]

export const OTHER_AREA = 'Sonstiges'

/** Tabellenname → Bereich */
export const TABLE_AREAS: ReadonlyMap<string, string> = new Map(
  FILES.flatMap(([label, mod]) => Object.values(mod).filter((v): v is MySqlTable => is(v, MySqlTable)).map(t => [getTableName(t), label] as const)),
)

export function tableArea(table: string): string {
  return TABLE_AREAS.get(table) ?? OTHER_AREA
}
