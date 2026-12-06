/**
 * Phase 8: Modset (05.1) aus dem Demo-Datenbestand (`modset`): Version, Preset-Namen, Kern-Mods, Creator DLCs
 * und optionale Mods mit Abhängigkeiten. Wurde das Modset im Portal gespeichert, bleibt es ohne --force-modset unverändert.
 */
import { and, eq, isNotNull, sql } from 'drizzle-orm'
import { type Database, saveStoredModset, schema as s, type StoredModset } from '@eudef/db'
import { compatNameFor, modsetIssues, parseGermanDate } from '@eudef/domain'

type Obj = Record<string, unknown>
const obj = (v: unknown): Obj => (v && typeof v === 'object' && !Array.isArray(v) ? v as Obj : {})
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])
const str = (v: unknown) => (typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '')

/** Demo-Form → gespeicherte Form. Kern: [Name, ID]; DLC: [Name, App-ID, Compat-ID, Compat-Name]; Option: { n, id, d, sub: [[Name, ID]] } */
export function readDemoModset(raw: unknown): { modset: StoredModset, updatedOn: string | null, by: string } | null {
  const M = obj(raw)
  if (!M.version) return null
  const pair = (x: unknown) => arr(x).map(str)
  return {
    modset: {
      version: str(M.version),
      coreName: str(M.coreName),
      additionalName: str(M.addName),
      core: arr(M.core).map(pair).map(([name = '', workshopId = '']) => ({ name, workshopId })),
      dlcs: arr(M.dlcs).map(pair).map(([name = '', appId = '', compatId = '', compatName = '']) => ({ name, appId, compatId, compatName: compatName || (compatId ? compatNameFor(name) : '') })),
      groups: arr(M.groups).map(obj).map(g => ({
        name: str(g.name),
        exactlyOne: g.one === true,
        options: arr(g.opts).map(obj).map(o => ({
          name: str(o.n),
          workshopId: str(o.id),
          description: str(o.d),
          warning: '',
          defaultOn: false,
          deps: arr(o.sub).map(pair).filter(([n]) => n).map(([name = '', workshopId = '']) => ({ name, workshopId })),
        })),
      })),
    },
    updatedOn: parseGermanDate(str(M.updated)),
    by: str(M.by),
  }
}

export async function writeModsetData(db: Database, json: string, opts: { force?: boolean, aliases?: Record<string, string> } = {}) {
  const read = readDemoModset(obj(JSON.parse(json)).modset)
  if (!read) return { written: false, note: 'Kein Modset im Demo-Datenbestand.' }
  const bad = modsetIssues(read.modset)
  if (bad.length) throw new Error(`Modset im Demo-Datenbestand unvollständig: ${bad.join(', ')}`)
  return db.transaction(async (tx) => {
    const edits = await tx.select({ n: sql<number>`count(*)` }).from(s.auditLog).where(and(eq(s.auditLog.action, 'modset.save'), isNotNull(s.auditLog.actorId)))
    if (Number(edits[0]?.n ?? 0) > 0 && !opts.force) return { written: false, note: 'Modset wurde im Portal gespeichert und bleibt (mit --force-modset überschreiben).' }
    const callsign = opts.aliases?.[read.by] ?? read.by
    const [by] = callsign ? await tx.select({ id: s.member.id }).from(s.member).where(eq(s.member.callsign, callsign)) : []
    await saveStoredModset(tx, read.modset, { updatedOn: read.updatedOn, updatedById: by?.id ?? null })
    const m = read.modset
    return { written: true, note: `Modset ${m.version}: ${m.core.length} Kern-Mods, ${m.dlcs.length} DLCs, ${m.groups.reduce((a, g) => a + g.options.length, 0)} optionale Mods${by ? '' : ' (Bearbeiter ohne Zuordnung)'}` }
  })
}
