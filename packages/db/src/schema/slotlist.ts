import { sql } from 'drizzle-orm'
import { type AnyMySqlColumn, check, index, json, mysqlEnum, mysqlTable, primaryKey, smallint, tinyint, uniqueIndex, varchar } from 'drizzle-orm/mysql-core'
import { createdAt, flag, fk, name, pk, sortOrder } from './_columns.ts'
import { catalogDlc } from './catalog.ts'
import { member } from './member.ts'
import { mission } from './mission.ts'
import { area, role } from './role.ts'

/*
 * Eine Vorlagen-Struktur für alles, was eine Slotliste hat: Gruppe → Trupp → Slot.
 * Eine Gruppe gehört entweder zu einer Team-Vorlage, zu einer Mission oder ist ein Preset
 * (dann ohne beides; owner_member_id gesetzt = eigenes Preset aus 02.1 Meine Vorlagen).
 * Dass nie beides gesetzt ist, prüft die Anwendung: MySQL erlaubt kein CHECK auf Spalten mit ON DELETE CASCADE.
 */

/** Funk eines Netzes: Gerät aus catalog_radio und Wert („211.0“ MHz bzw. „2/5“ = Block 2, Kanal 5) */
export interface RadioSetting { radioId: number | null, value: string }
/** Longrange-Netz einer Slotliste (Standard: ein Führungsnetz für Hotel, Führung und Gruppenführer) */
export interface LongrangeNet extends RadioSetting { key: string, name: string, call: string }
/** Funk der ganzen Slotliste (Team-Vorlage bzw. Mission) */
export interface ListRadio { nets: LongrangeNet[] }
/** Funk eines Teams: eigenes Shortrange-Netz (Gruppenführung), Longrange-Netz der Führer, „Meldet an“ (Gruppenkennung, '' = automatisch) */
export interface GroupRadio { sr: RadioSetting | null, lr: string | null, reportsTo: string }

/** Team-Vorlage: ganze Slotliste (Demo `templates` = „Standard“, `teamSets`, `presets.mine[].sets`) */
export const teamSet = mysqlTable('team_set', {
  id: pk(),
  name: name().notNull(),
  isStandard: flag(),
  /** Eigene Vorlage eines Mitglieds (nur für diese Person sichtbar) */
  ownerMemberId: fk().references(() => member.id, { onDelete: 'cascade' }),
  /** Longrange-Netze (Funkplan); null = noch nie gesetzt */
  radio: json().$type<ListRadio>(),
  /** Deaktiviert: bleibt gespeichert, wird bei der Missionserstellung aber nicht mehr angeboten */
  disabled: flag(),
  sort: sortOrder(),
  createdAt: createdAt(),
})

/** „ausbildung“: Ausbildungsgruppe, für die keine Begrenzungen gelten */
export const GROUP_KINDS = ['fuehrung', 'gruppe', 'unterstuetzung', 'trupp', 'ausbildung'] as const

/** Team bzw. Gruppe (Demo `groups[]`, `presets.groups/trupps`) */
export const slotGroup = mysqlTable('slot_group', {
  id: pk(),
  teamSetId: fk().references(() => teamSet.id, { onDelete: 'cascade' }),
  missionId: fk().references((): AnyMySqlColumn => mission.id, { onDelete: 'cascade' }),
  /** Nur Presets: Besitzer eines eigenen Presets */
  ownerMemberId: fk().references(() => member.id, { onDelete: 'cascade' }),
  /** Kennung innerhalb der Slotliste, z. B. „alpha“, „fox“, „zeus“ */
  key: varchar({ length: 32 }).notNull(),
  name: name().notNull(),
  kind: mysqlEnum(GROUP_KINDS).notNull(),
  side: varchar({ length: 16 }).notNull().default(''),
  /** an / bei Bedarf / aus */
  mode: mysqlEnum(['on', 'on_demand', 'off']).notNull().default('on'),
  /** Vom Zeus freigegeben („bei Bedarf“ geöffnet) */
  isOpen: flag(),
  note: varchar({ length: 512 }).notNull().default(''),
  /** Funk des Teams (Funkplan); null = keine Vorgabe */
  radio: json().$type<GroupRadio>(),
  /** Nur Presets: deaktiviert = bleibt gespeichert, wird beim Missionsbau aber nicht mehr angeboten */
  disabled: flag(),
  sort: sortOrder(),
}, t => [
  index('slot_group_team_set_idx').on(t.teamSetId),
  index('slot_group_mission_idx').on(t.missionId),
])

/** Trupp innerhalb einer Gruppe (Demo `groups[].trupps`: V, A …) */
export const slotSquad = mysqlTable('slot_squad', {
  id: pk(),
  groupId: fk().notNull().references(() => slotGroup.id, { onDelete: 'cascade' }),
  key: varchar({ length: 8 }).notNull(),
  name: name().notNull(),
  note: varchar({ length: 512 }).notNull().default(''),
  /** Shortrange-Netz des Trupps (Funkplan); null = keine Vorgabe */
  radio: json().$type<RadioSetting>(),
  sort: sortOrder(),
}, t => [uniqueIndex('slot_squad_group_key_uq').on(t.groupId, t.key)])

/**
 * Bedingung am Slot (Demo `slots[].c`), als Baum gespeichert, weil nie danach gefiltert wird:
 * bei Bedarf, Einsteigerslots belegt, Spielerzahl gesamt, Anzahl in Gruppe, Team(s) voll,
 * bestimmte Slots besetzt, kombiniert mit UND/ODER.
 */
export type SlotCondition
  = | { k: 'wb' }
    | { k: 'E' }
    | { k: 'total', n: number }
    | { k: 'count', group: string, n: number }
    | { k: 'full', teams: string[] }
    | { k: 'slots', slots: string[] }
    | { k: 'multi', op: 'and' | 'or', parts: SlotCondition[] }

/** Slot (Demo `groups[].slots`). Position = sort innerhalb der Gruppe. */
export const slot = mysqlTable('slot', {
  id: pk(),
  groupId: fk().notNull().references(() => slotGroup.id, { onDelete: 'cascade' }),
  /** Trupp-Kennung: '' ohne Trupp, 'L' Gruppenführung, sonst slot_squad.key */
  squadKey: varchar({ length: 8 }).notNull().default(''),
  roleId: fk().notNull().references(() => role.id),
  /** Bereich, auf den der Slot bucht (Standard: Bereich der Rolle) */
  areaId: fk().notNull().references(() => area.id),
  condition: json().$type<SlotCondition>(),
  /** Feste Besetzung */
  fixedMemberId: fk().references(() => member.id, { onDelete: 'set null' }),
  /** Buddyteam 1–5 */
  buddyTeam: tinyint({ unsigned: true }),
  note: varchar({ length: 512 }).notNull().default(''),
  sort: sortOrder(),
}, t => [
  index('slot_group_sort_idx').on(t.groupId, t.sort),
  check('slot_buddy_team_chk', sql`${t.buddyTeam} IS NULL OR ${t.buddyTeam} BETWEEN 1 AND 5`),
])

/** Benötigte DLCs eines Slots */
export const slotDlc = mysqlTable('slot_dlc', {
  slotId: fk().notNull().references(() => slot.id, { onDelete: 'cascade' }),
  dlcId: fk().notNull().references(() => catalogDlc.id, { onDelete: 'cascade' }),
}, t => [primaryKey({ columns: [t.slotId, t.dlcId] })])

/** Begrenzung / Slotlimit (Demo `rules`): Min./Max. je Rolle bzw. Rollengruppe */
export const slotLimit = mysqlTable('slot_limit', {
  id: pk(),
  scope: mysqlEnum(['mission', 'team', 'gruppe', 'trupp', 'fuehrung']).notNull(),
  /** true = jede Rolle einzeln zählen („je Rolle“), false = alle Rollen zusammen */
  perRole: flag(),
  min: smallint({ unsigned: true }),
  max: smallint({ unsigned: true }),
  note: varchar({ length: 255 }).notNull().default(''),
  sort: sortOrder(),
})

export const slotLimitRole = mysqlTable('slot_limit_role', {
  limitId: fk().notNull().references(() => slotLimit.id, { onDelete: 'cascade' }),
  roleId: fk().notNull().references(() => role.id, { onDelete: 'cascade' }),
}, t => [primaryKey({ columns: [t.limitId, t.roleId] })])
