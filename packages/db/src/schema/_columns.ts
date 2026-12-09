import { sql } from 'drizzle-orm'
import { boolean, customType, date, datetime, decimal, int, mysqlEnum, smallint, varchar } from 'drizzle-orm/mysql-core'

/**
 * Gemeinsame Spalten-Bausteine.
 * - Spaltennamen entstehen aus den Feldnamen (casing: snake_case).
 * - Zeitpunkte: DATETIME(3) in UTC. Kalendertage: DATE als Text "YYYY-MM-DD".
 * - Stunden: DECIMAL(7,2), als number gelesen.
 */

/** Primärschlüssel: INT UNSIGNED AUTO_INCREMENT */
export const pk = () => int({ unsigned: true }).autoincrement().primaryKey()

/** Fremdschlüssel-Spalte passend zu pk() */
export const fk = () => int({ unsigned: true })

/** Zeitpunkt in UTC mit Millisekunden */
export const instant = () => datetime({ mode: 'date', fsp: 3 })

/** Kalendertag ohne Zeitzone, "YYYY-MM-DD" */
export const day = () => date({ mode: 'string' })

export const hours = () => decimal({ precision: 7, scale: 2, mode: 'number' })

export const factor = () => decimal({ precision: 5, scale: 3, mode: 'number' })

export const createdAt = () => instant().notNull().default(sql`(CURRENT_TIMESTAMP(3))`)

export const updatedAt = () => instant().notNull().default(sql`(CURRENT_TIMESTAMP(3))`).$onUpdate(() => new Date())

export const sortOrder = () => smallint({ unsigned: true }).notNull().default(0)

export const flag = () => boolean().notNull().default(false)

export const name = (length = 128) => varchar({ length })

export const hexColor = () => varchar({ length: 7 })

/** Slotfreigabe-Stufe: X frei · 1 ab 1st UP · 2 ab 2nd UP · N verboten */
export const UNLOCK_LEVELS = ['X', '1', '2', 'N'] as const
export const unlockLevel = () => mysqlEnum(UNLOCK_LEVELS)

/** Art eines Events (Demo: HAUPTEVENT, OFFDUTY, MANÖVER, AUSBILDUNG) */
export const EVENT_TYPES = ['main_event', 'off_duty', 'drill', 'training'] as const
export const eventType = () => mysqlEnum(EVENT_TYPES)

/** MEDIUMBLOB (bis 16 MB) als Buffer */
export const mediumblob = customType<{ data: Buffer, driverData: Buffer }>({
  dataType: () => 'mediumblob',
  fromDriver: v => Buffer.isBuffer(v) ? v : Buffer.from(v as unknown as Uint8Array),
})
