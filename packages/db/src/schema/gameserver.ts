import { mysqlTable, smallint, varchar } from 'drizzle-orm/mysql-core'
import { createdAt, flag, name, pk, sortOrder, updatedAt } from './_columns.ts'

/*
 * Arma-3-Gameserver (Adminpanel › Verbindungen › Gameserver, Wunsch thehairy 09.12.2026): beliebig viele Server mit
 * Adresse, Spielport und Passwort. Missionen wählen einen davon; der Serverstatus prüft jeden mit „Status prüfen“.
 */
export const gameServer = mysqlTable('game_server', {
  id: pk(),
  name: name(80).notNull(),
  /** IP oder Hostname ohne Port */
  host: varchar({ length: 255 }).notNull(),
  /** Spielport (Arma 3 Standard 2302) */
  gamePort: smallint({ unsigned: true }).notNull().default(2302),
  /** Steam-Abfrageport; null = Spielport + 1 */
  queryPort: smallint({ unsigned: true }),
  /** Serverpasswort; Mitglieder sehen es auf der Missionsseite, sobald der Server offen ist */
  password: varchar({ length: 128 }).notNull().default(''),
  /** Kurzer Hinweis für Mitglieder (z. B. „Trainingsserver, ohne Mods“) */
  note: varchar({ length: 255 }).notNull().default(''),
  /** Vorauswahl für neue Missionen und Server für Missionen ohne eigene Wahl */
  isDefault: flag(),
  /** Steam-Abfrage im Serverstatus */
  statusCheck: flag(),
  /** Ausgeblendet: nicht mehr für neue Missionen wählbar, keine Prüfung */
  disabled: flag(),
  sort: sortOrder(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
})

export type GameServerRow = typeof gameServer.$inferSelect
