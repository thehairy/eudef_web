/**
 * Arsenal › Import für die neue Struktur: Zeilen aus dem Arsenal-Script (im Browser gelesen und geplant, siehe
 * @eudef/domain arsenal-script.ts) in Waffenklassen, Itemklassen und Arsenal schreiben. Je gewählter Tabelle:
 * ergänzen (Vorhandenes bleibt unverändert, gleiche Zeilen werden übersprungen) oder ersetzen (Tabelle leeren und neu
 * füllen; nur nach Sicherung und Bestätigung). Alles in einer Transaktion, eingefügt in Blöcken zu 200. Die Arsenale
 * aus der Zuordnung kommen in die Namensliste des Reiters Arsenale.
 */
import { ARSENAL_LIST_KINDS, type ArsenalListKind } from '@eudef/domain'
import { armaId as q } from './arma-sync.ts'
import { arma, audit, checkGroup, checkName, checkStage, checkZuordnung, specOf } from './arsenal-lists.ts'
import { addLoadoutNames } from './arsenal-loadouts.ts'
import type { ArmaCtx } from './arsenal-tables.ts'
import { type Actor, ServiceError } from './member-admin.ts'
import type { Db } from './people.ts'

export const SCRIPT_IMPORT_MAX = 20_000
const CHUNK = 200
const NOTE_MAX = 2000

export interface ScriptImportRow {
  /** Klasse bzw. Typ */
  group: string
  name: string
  beschreibung?: string | null
  stufe?: number
  zuordnung?: string[]
}

export type ScriptImportInput = {
  mode: 'add' | 'replace'
  /** Arsenale für die Namensliste */
  arsenals?: string[]
} & Partial<Record<ArsenalListKind, ScriptImportRow[]>>

export interface ScriptImportPart {
  kind: ArsenalListKind
  table: string
  deleted: number
  inserted: number
  /** schon vorhanden (Ergänzen) oder doppelt in der Liste */
  skipped: number
}

const lower = (v: string) => v.toLowerCase()

export async function importScriptTables(db: Db, ctx: ArmaCtx, actor: Actor, input: ScriptImportInput) {
  const parts = ARSENAL_LIST_KINDS.filter(k => input[k] !== undefined)
  if (!parts.length) throw new ServiceError('Bitte mindestens eine Tabelle wählen.', 400)
  for (const kind of parts) {
    const rows = input[kind]!
    if (rows.length > SCRIPT_IMPORT_MAX) throw new ServiceError(`Höchstens ${SCRIPT_IMPORT_MAX} Zeilen je Tabelle.`, 400)
    for (const r of rows) {
      checkGroup(kind, r.group)
      checkName(r.name)
      if (kind === 'weapons') checkStage(r.stufe)
      if (kind === 'loadouts') checkZuordnung(r.zuordnung)
    }
  }
  checkZuordnung(input.arsenals)
  const { settings, pool } = ctx
  return arma(async () => {
    const specs = await Promise.all(parts.map(k => specOf(pool, settings, k)))
    const result: ScriptImportPart[] = []
    const conn = await pool.getConnection()
    try {
      await conn.beginTransaction()
      for (const spec of specs) {
        const t = q(spec.table)
        const keyOf = (group: string, name: string) => (spec.perGroup ? `${lower(group)}\u0000${lower(name)}` : lower(name))
        const taken = new Set<string>()
        let deleted = 0
        if (input.mode === 'replace') {
          const [del] = await conn.query(`DELETE FROM ${t}`)
          deleted = (del as { affectedRows: number }).affectedRows
        }
        else {
          const [have] = await conn.query(`SELECT ${q(spec.group)} AS g, ${q(spec.name)} AS n FROM ${t}`)
          for (const h of have as { g: unknown, n: unknown }[]) taken.add(keyOf(String(h.g ?? ''), String(h.n ?? '')))
        }
        const cols = [spec.group, spec.name]
        if (spec.has('Beschreibung')) cols.push('Beschreibung')
        if (spec.hasStage) cols.push('Stufe')
        if (spec.hasZuordnung) cols.push('Zuordnung')
        if (spec.has('created_by')) cols.push('created_by')
        if (spec.has('updated_by')) cols.push('updated_by')
        const values: unknown[][] = []
        let skipped = 0
        for (const r of input[spec.kind]!) {
          const k = keyOf(r.group, r.name)
          if (taken.has(k)) {
            skipped++
            continue
          }
          taken.add(k)
          values.push(cols.map((c) => {
            if (c === spec.group) return r.group
            if (c === spec.name) return r.name
            if (c === 'Beschreibung') return r.beschreibung?.trim().slice(0, NOTE_MAX) || null
            if (c === 'Stufe') return r.stufe ?? 0
            if (c === 'Zuordnung') return r.zuordnung?.length ? [...new Set(r.zuordnung)].join(',') : null
            return actor.callsign
          }))
        }
        for (let i = 0; i < values.length; i += CHUNK) {
          await conn.query(`INSERT INTO ${t} (${cols.map(q).join(', ')}) VALUES ?`, [values.slice(i, i + CHUNK)])
        }
        result.push({ kind: spec.kind, table: spec.table, deleted, inserted: values.length, skipped })
      }
      await conn.commit()
    }
    catch (e) {
      await conn.rollback().catch(() => {})
      throw e
    }
    finally {
      conn.release()
    }
    const arsenalsAdded = input.arsenals?.length ? await addLoadoutNames(db, actor, input.arsenals, 'Aus dem Script importiert') : []
    await audit(db, actor, 'arsenal.list.import', settings.prefix, { mode: input.mode, parts: result, arsenalsAdded })
    return { parts: result, arsenalsAdded }
  })
}
