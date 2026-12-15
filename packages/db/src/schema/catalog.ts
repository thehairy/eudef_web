import { decimal, json, mysqlEnum, mysqlTable, smallint, text, uniqueIndex, varchar } from 'drizzle-orm/mysql-core'
import { createdAt, day, flag, fk, instant, name, pk, sortOrder, updatedAt } from './_columns.ts'
import { member } from './member.ts'
import { upload } from './upload.ts'

/* Kataloge, Modset, Einstellungen (Changelog: changelog.ts). */

export const catalogMap = mysqlTable('catalog_map', {
  id: pk(),
  name: name(64).notNull().unique(),
  /** Biom bestimmt das Kartenmotiv: insel, tropen, wald, winter, steppe, wueste … */
  biome: varchar({ length: 16 }).notNull(),
  /** Hochgeladenes Kartenbild: /api/maps/<id>/image?v=…; leer = erzeugtes Motiv nach Gelände */
  image: varchar({ length: 255 }),
  /** Kartenbild (06.3): PNG, JPG oder WebP bis 3 MB */
  imageUploadId: fk().references(() => upload.id),
  sort: sortOrder(),
})

export const catalogDlc = mysqlTable('catalog_dlc', {
  id: pk(),
  name: name(64).notNull().unique(),
  sort: sortOrder(),
})

/**
 * Fahrzeugarten (pflegen Admins unter Katalog › Fahrzeuge). `key` steht in catalog_vehicle.kind und in Briefings
 * (Freitext-Fahrzeuge) und bleibt beim Umbenennen gleich. Platzhalterbild optional: ohne Bild zeichnet das Portal das
 * eingebaute Motiv der Art (rad, kette, heli …) bzw. ein neutrales Motiv.
 */
export const catalogVehicleKind = mysqlTable('catalog_vehicle_kind', {
  id: pk(),
  key: varchar({ length: 16 }).notNull().unique(),
  name: name(64).notNull().unique(),
  imageUploadId: fk().references(() => upload.id),
  sort: sortOrder(),
})

/**
 * Fahrzeugkatalog (WUN-59): pflegen Admins unter Missionen › Karten & Loadouts, der Briefing-Baustein „Fahrzeuge &
 * Fuhrpark“ wählt daraus oder nimmt Freitext. `kind` siehe VEHICLE_KINDS (domain), Bild optional (PNG/JPG/WebP).
 */
export const catalogVehicle = mysqlTable('catalog_vehicle', {
  id: pk(),
  name: name(128).notNull().unique(),
  kind: varchar({ length: 16 }).notNull(),
  /** Besatzung (Fahrer, Kommandant, Richtschütze …); leer = unbekannt */
  crew: smallint({ unsigned: true }),
  /** Passagierplätze für Aufgesessene; leer = unbekannt */
  passengers: smallint({ unsigned: true }),
  /** Bewaffnung als Liste (Freitext je Eintrag, z. B. „2× MG3“) */
  arms: json().$type<string[]>().notNull(),
  dlcId: fk().references(() => catalogDlc.id, { onDelete: 'set null' }),
  imageUploadId: fk().references(() => upload.id),
  sort: sortOrder(),
})

export const catalogLoadout = mysqlTable('catalog_loadout', {
  id: pk(),
  name: name(128).notNull().unique(),
  sort: sortOrder(),
})

const mhz = () => decimal({ precision: 8, scale: 3, mode: 'number' })

/**
 * Funkgerät (Funkplan): Reichweite, Einstellart und Band. Leere Bänder = keine Prüfung. Bänder sind nur Hinweise:
 * außerhalb „empfohlen“ gelb, außerhalb „Band“ rot; Speichern sperren sie nie (andere Modliste, Cold War).
 */
export const catalogRadio = mysqlTable('catalog_radio', {
  id: pk(),
  name: name(64).notNull().unique(),
  /** Standardgerät je Reichweite: neue Teams bekommen das Kurzstrecken-Gerät, Longrange-Netze das Langstrecken-Gerät */
  isDefault: flag(),
  reach: mysqlEnum(['kurz', 'lang']).notNull().default('kurz'),
  /**
   * mhz = Frequenz in MHz, kanal = Block und Kanal (z. B. PRC-343), preset = Kanalnummer oder freie Frequenz
   * (SEM 52 SL: Kanal 1–12 oder Kanal H, SEM 70: AKW 001–999 oder HW)
   */
  tuning: mysqlEnum(['mhz', 'kanal', 'preset']).notNull().default('mhz'),
  bandMin: mhz(),
  bandMax: mhz(),
  recMin: mhz(),
  recMax: mhz(),
  /** Einstellart „kanal“: Anzahl Blöcke und Kanäle je Block; „preset“: Anzahl Kanäle (Blöcke leer) */
  blocks: smallint({ unsigned: true }),
  channels: smallint({ unsigned: true }),
  /** Raster der Frequenz in kHz (ACRE: SEM 25, PRC-77 50); leer = keine Prüfung */
  stepKhz: smallint({ unsigned: true }),
  /** Nur „preset“: Name der Kanalwahl („Kanal“, „AKW“) und der freien Frequenz („Kanal H“, „HW“) */
  channelLabel: varchar({ length: 16 }),
  freeLabel: varchar({ length: 16 }),
  sort: sortOrder(),
})

/** Modset (Demo `modset`), genau eine Zeile */
export const modset = mysqlTable('modset', {
  id: pk(),
  version: varchar({ length: 32 }).notNull(),
  coreName: name(128).notNull(),
  additionalName: name(128).notNull(),
  updatedOn: day(),
  updatedById: fk().references(() => member.id, { onDelete: 'set null' }),
  updatedAt: updatedAt(),
})

/** Kern-Mod oder Creator-DLC des Modsets, Reihenfolge = Ladereihenfolge */
export const modsetItem = mysqlTable('modset_item', {
  id: pk(),
  kind: mysqlEnum(['core', 'dlc']).notNull(),
  name: name(255).notNull(),
  workshopId: varchar({ length: 32 }),
  /** Nur DLC: Steam-App-ID; workshopId ist dann die Compat-Workshop-ID */
  steamAppId: varchar({ length: 32 }),
  compatName: varchar({ length: 255 }),
  /** Kern-Mod auf der Landingpage vorstellen */
  featured: flag(),
  sort: sortOrder(),
})

/** Gruppe optionaler Mods; one = genau eine Auswahl (mit „Ohne“) */
export const modsetGroup = mysqlTable('modset_group', {
  id: pk(),
  name: name(128).notNull(),
  exactlyOne: flag(),
  sort: sortOrder(),
})

export const modsetOption = mysqlTable('modset_option', {
  id: pk(),
  groupId: fk().notNull().references(() => modsetGroup.id, { onDelete: 'cascade' }),
  name: name(255).notNull(),
  /** Ohne Workshop-ID für Spieler gesperrt */
  workshopId: varchar({ length: 32 }),
  description: text(),
  /** Warnung, die Spieler immer sehen (z. B. nur für den Missionsbau); leer = keine */
  warning: varchar({ length: 1000 }).notNull().default(''),
  /** Standardmäßig aktiv: Spieler wählen die Mod selbst ab */
  defaultOn: flag(),
  /** Auf der Landingpage vorstellen */
  featured: flag(),
  /** Abhängigkeiten und Compats, die automatisch mitkommen: [{ n, id }] */
  dependencies: json().$type<{ name: string, workshopId: string }[]>(),
  sort: sortOrder(),
})

/**
 * Archiv der Modset-Versionen: je Version der letzte gespeicherte Stand (ganzes Modset als JSON wie `ModsetContent`).
 * Die aktuelle Version steht zusätzlich in `modset`/`modset_item`/…; ältere bleiben hier zum Herunterladen.
 */
export const modsetVersion = mysqlTable('modset_version', {
  id: pk(),
  version: varchar({ length: 32 }).notNull(),
  content: json().$type<Record<string, unknown>>().notNull(),
  savedOn: day(),
  savedById: fk().references(() => member.id, { onDelete: 'set null' }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, t => [uniqueIndex('modset_version_version_uq').on(t.version)])

/** Zwischenspeicher für Titel und Beschreibung aus dem Steam Workshop (Landingpage), einmal am Tag erneuert */
export const workshopInfo = mysqlTable('workshop_info', {
  workshopId: varchar({ length: 32 }).primaryKey(),
  title: varchar({ length: 255 }).notNull().default(''),
  /** Beschreibung als Steam-BBCode, wie geliefert (gekürzt auf 20 000 Zeichen) */
  description: text().notNull(),
  /** false: Steam kennt die ID nicht oder sie ist privat */
  found: flag(),
  fetchedAt: instant().notNull(),
})

/**
 * Einzelwerte und Regel-Konfiguration als JSON: trainerFactor, fbEditDays, absAlert,
 * sancRules, mxCfg, delSeq … Werte, nach denen gefiltert wird, gehören nicht hierher.
 */
export const setting = mysqlTable('setting', {
  key: varchar({ length: 64 }).primaryKey(),
  value: json().notNull(),
  updatedAt: updatedAt(),
  updatedById: fk().references(() => member.id, { onDelete: 'set null' }),
})
