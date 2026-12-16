import { index, mysqlEnum, mysqlTable, primaryKey, varchar } from 'drizzle-orm/mysql-core'
import { factor, flag, fk, hexColor, name, pk, sortOrder, unlockLevel } from './_columns.ts'
import { member } from './member.ts'
import { rank } from './organisation.ts'

/* Bereiche (Stundenkonten), Rollen und Slotfreigaben. */

/** Bereich / Stundenkonto (Demo `areas`): KI, San, Fhr … */
export const area = mysqlTable('area', {
  id: pk(),
  code: varchar({ length: 16 }).notNull().unique(),
  name: name(64).notNull(),
  color: hexColor().notNull(),
  sort: sortOrder(),
})

/** Stundenweitergabe per Faktor (Demo `areas[].dist`): 3 h Fhr → 3 h KI + 0,75 h ZgF */
export const areaTransfer = mysqlTable('area_transfer', {
  fromAreaId: fk().notNull().references(() => area.id, { onDelete: 'cascade' }),
  toAreaId: fk().notNull().references(() => area.id, { onDelete: 'cascade' }),
  factor: factor().notNull(),
}, t => [primaryKey({ columns: [t.fromAreaId, t.toAreaId] })])

/** Rolle im Rollenkatalog (Demo `roles`), Reihenfolge = Slotfreigaben-Matrix */
export const role = mysqlTable('role', {
  id: pk(),
  name: name(64).notNull().unique(),
  /** Normalisierter Schlüssel wie in der Demo („stvgrpfhr“) für Import und Abgleich */
  slug: varchar({ length: 64 }).notNull().unique(),
  areaId: fk().notNull().references(() => area.id),
  hint: varchar({ length: 255 }).notNull().default(''),
  /** Grundfreigabe: ohne eigene Freigabe fest besetzbar (Einsteigerslot) */
  baseUnlock: flag(),
  /**
   * Für alle gesperrt: ohne eigene Freigabe (X/1st/2nd) wirkt die Rolle wie verboten – auch Grundfreigabe und
   * bedingte Freigaben öffnen sie nicht. Eigene Freigaben sind die Ausnahmen. Schließt die Grundfreigabe aus.
   */
  lockedAll: flag(),
  /** Führungsebene für die Führungsbewertung im AAR (Schritt 4): Zug, Gruppe, Trupp; leer = keine Führungsrolle */
  leadLevel: mysqlEnum(['team', 'group', 'platoon']),
  /**
   * Fachführung für einen Bereich (z. B. Leitender Arzt für den Sanitätsdienst): alle Anwesenden mit Slot in diesem
   * Bereich bewerten die Rolle im AAR als ihren Führer, gruppenübergreifend (Entscheidung 08.12.2026)
   */
  leadAreaId: fk().references(() => area.id, { onDelete: 'set null' }),
  disabled: flag(),
  sort: sortOrder(),
})

/**
 * Slotfreigabe je Mitglied und Rolle (Demo `unlock`). Keine Zeile = nur durch den Zeus slotbar,
 * außer die Rolle hat die Grundfreigabe; bei einer für alle gesperrten Rolle heißt keine Zeile „verboten“. `source` merkt sich die Herkunft beim Import
 * (z. B. 'NE' = im Skilltree „nicht existent“, vorerst wie verboten).
 */
export const unlock = mysqlTable('unlock', {
  memberId: fk().notNull().references(() => member.id, { onDelete: 'cascade' }),
  roleId: fk().notNull().references(() => role.id, { onDelete: 'cascade' }),
  level: unlockLevel().notNull(),
  source: varchar({ length: 16 }),
}, t => [primaryKey({ columns: [t.memberId, t.roleId] }), index('unlock_role_idx').on(t.roleId)])

/**
 * Bedingte Freigabe: Hat Rolle A eine der Stufen `ifLevels`, dann Rollen B… mindestens `thenLevel`. Live berechnet.
 * `ifLevels` ist eine Liste von Stufencodes („X,2“). Die Demo kennt nur „mindestens“ (= X,1 für „mindestens 1st UP“);
 * die Rollen-Matrix der Mitgliederliste braucht genaue Stufen (z. B. Stv. GrpFhr. 2nd UP oder X → GrpFhr. 1st UP).
 * Zusätzlich kann eine Regel Ränge verlangen (unlock_rule_rank, einer davon genügt): `rankMode` verknüpft sie mit
 * der Rollen-Bedingung per UND/ODER. Ohne Bedingungsrolle (`ifRoleId` NULL) zählt nur der Rang; `ifLevels` ist dann leer.
 */
export const unlockRule = mysqlTable('unlock_rule', {
  id: pk(),
  ifRoleId: fk().references(() => role.id, { onDelete: 'cascade' }),
  ifLevels: varchar({ length: 16 }).notNull(),
  rankMode: mysqlEnum(['and', 'or']).notNull().default('and'),
  thenLevel: unlockLevel().notNull(),
  /**
   * Nur bei Regeln mit Ausbildungscenter-Bedingungen (BUG-27): an = „Regel“, live berechnet (gilt nur, solange erfüllt);
   * aus = „Fest“, einmalig als eigene Freigabe eingetragen (unlock_grant).
   */
  live: flag(),
  sort: sortOrder(),
})

/** Rang-Bedingung einer Regel: Das Mitglied braucht einen dieser Ränge (aktueller Rang) */
export const unlockRuleRank = mysqlTable('unlock_rule_rank', {
  ruleId: fk().notNull().references(() => unlockRule.id, { onDelete: 'cascade' }),
  rankId: fk().notNull().references(() => rank.id, { onDelete: 'cascade' }),
}, t => [primaryKey({ columns: [t.ruleId, t.rankId] }), index('unlock_rule_rank_rank_idx').on(t.rankId)])

export const unlockRuleTarget = mysqlTable('unlock_rule_target', {
  ruleId: fk().notNull().references(() => unlockRule.id, { onDelete: 'cascade' }),
  roleId: fk().notNull().references(() => role.id, { onDelete: 'cascade' }),
}, t => [primaryKey({ columns: [t.ruleId, t.roleId] })])
