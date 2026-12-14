import { json, mysqlTable, varchar } from 'drizzle-orm/mysql-core'
import { fk, instant, updatedAt } from './_columns.ts'
import { mission } from './mission.ts'

/* Discord-Sync (apps/web/server/lib/discord-sync.ts). Einstellungen stehen in `setting` unter dem Schlüssel 'discord'. */

/**
 * Discord-Stand je Mission: eigener Text-Channel und welche Ankündigungen schon gepostet sind.
 * Der Abgleich im Minutentakt setzt die Zeitpunkte erst nach erfolgreichem Post, ein Fehler wird beim nächsten Takt wiederholt.
 */
export const discordMission = mysqlTable('discord_mission', {
  missionId: fk().primaryKey().references(() => mission.id, { onDelete: 'cascade' }),
  channelId: varchar({ length: 32 }),
  createdAt: instant(),
  signupPostedAt: instant(),
  /** 1st UP bzw. 2nd UP gepostet */
  up1PostedAt: instant(),
  up2PostedAt: instant(),
  /** Zuletzt „Server offen“ (Zeus-Knopf); sperrt Wiederholungen für ein paar Minuten */
  serverOpenAt: instant(),
  /** Abgeschlossen: Zusammenfassung im Archiv-Channel (falls gesetzt), Missions-Channel gelöscht */
  archivedAt: instant(),
  /** Abschlussstatistik aus dem AAR gepostet (mit dem Abschluss oder, bei spätem AAR, danach) */
  statsPostedAt: instant(),
  /** Erste Nachricht im Missions-Channel; wird bearbeitet, wenn sich Vorlage oder Mission ändern */
  introMessageId: varchar({ length: 32 }),
  /** Prüfsumme der zuletzt gesendeten ersten Nachricht */
  introHash: varchar({ length: 64 }),
  /** Prüfsumme von Channel-Name und -Thema; weicht sie ab (Titel oder Datum geändert), wird der Channel umbenannt */
  channelHash: varchar({ length: 64 }),
  /** Archiv als Forum: Beitrag (Thread) zu dieser Mission, dort landet auch eine spät nachgereichte Statistik */
  archiveThreadId: varchar({ length: 32 }),
  /** Feedback-Ergebnis (Bewertungen mit Vergleich) nach dem Ende der ersten Feedback-Frist gepostet */
  feedbackPostedAt: instant(),
})

/**
 * Discord-Rollen, die der Rollen-Abgleich einem Konto zuletzt zugeteilt hat. Sie gelten weiter als verwaltet, auch wenn
 * ihre Zuordnung gelöscht wurde, damit beim Entfernen einer Zuordnung niemand die Rolle behält.
 */
export const discordRoleState = mysqlTable('discord_role_state', {
  discordId: varchar({ length: 32 }).primaryKey(),
  roles: json().$type<string[]>().notNull(),
  updatedAt: updatedAt(),
})
