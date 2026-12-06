/**
 * 05.1 Modset: lesen für alle Mitglieder, speichern mit „Modset & optionale Mods bearbeiten“ (modset.edit).
 * Das Modset ist eine Zeile (`modset`) mit Kern-Mods und DLCs (`modset_item`) und optionalen Mods (`modset_group/_option`).
 * Speichern ersetzt den Inhalt in einer Transaktion, setzt die Version nach SemVer (Hand-Version hat Vorrang)
 * und schreibt das Änderungsprotokoll der Rechte (06 Rechte › Übersicht) wie in der Demo.
 */
import { count, eq, listModsetVersions, loadModsetVersion, loadStoredModset, saveStoredModset, schema as s, type Database } from '@eudef/db'
import { berlinDate, compatNameFor, modsetIssues, type ModsetContent, nextModsetVersion, normalizeModsetContent, SEMVER_LABEL } from '@eudef/domain'
import { type Actor, ServiceError } from './member-admin.ts'
import type { Db } from './people.ts'
import { invalidateFeaturedMods } from './workshop.ts'

type Tx = Parameters<Parameters<Database['transaction']>[0]>[0]

export interface ModsetView extends ModsetContent {
  /** Kalendertag der letzten Änderung (YYYY-MM-DD) oder null, solange es noch kein Modset gibt */
  updatedOn: string | null
  updatedBy: string | null
  exists: boolean
}

/** Leeres Modset, solange weder Import noch Verwaltung eines angelegt haben */
const EMPTY: ModsetContent = { version: 'v1.0.0', coreName: 'EuDef Core', additionalName: 'EuDef Additional', core: [], dlcs: [], groups: [] }

export async function loadModset(db: Db): Promise<ModsetView> {
  const m = await loadStoredModset(db)
  if (!m) return { ...EMPTY, updatedOn: null, updatedBy: null, exists: false }
  const { updatedById: _id, ...rest } = m
  return { ...rest, exists: true }
}

export interface ModsetVersionEntry {
  version: string
  savedOn: string | null
  savedBy: string | null
  current: boolean
  /** Missionen, die diese Version fest eingetragen haben */
  missions: number
}

/** Alle Versionen zum Herunterladen, aktuelle zuerst; die aktuelle steht immer drin (auch vor dem ersten Archiv-Eintrag) */
export async function modsetVersions(db: Db): Promise<ModsetVersionEntry[]> {
  const [cur, list, uses] = await Promise.all([
    loadStoredModset(db),
    listModsetVersions(db),
    db.select({ v: s.mission.modsetVersion, n: count() }).from(s.mission).groupBy(s.mission.modsetVersion),
  ])
  const used = new Map(uses.map(u => [u.v, Number(u.n)]))
  const out: ModsetVersionEntry[] = cur ? [{ version: cur.version, savedOn: cur.updatedOn, savedBy: cur.updatedBy, current: true, missions: used.get(cur.version) ?? 0 }] : []
  for (const v of list) if (v.version !== cur?.version) out.push({ ...v, current: false, missions: used.get(v.version) ?? 0 })
  return out
}

/** Modset in einer bestimmten Version: die aktuelle aus den Tabellen, ältere aus dem Archiv; null = unbekannt */
export async function loadModsetAt(db: Db, version: string): Promise<ModsetView | null> {
  const cur = await loadModset(db)
  if (!version || version === cur.version) return cur
  const v = await loadModsetVersion(db, version)
  if (!v) return null
  return { ...normalizeModsetContent(v.content), version: v.version, updatedOn: v.savedOn, updatedBy: v.savedBy, exists: true }
}

/** Archivierte (nicht aktuelle) Version löschen; nicht, solange Missionen sie verwenden */
export async function deleteModsetVersion(db: Database, actor: Actor, version: string) {
  return db.transaction(async (tx: Tx) => {
    const cur = await loadStoredModset(tx)
    if (cur?.version === version) throw new ServiceError('Die aktuelle Version lässt sich nicht löschen.', 409)
    const [uses] = await tx.select({ n: count() }).from(s.mission).where(eq(s.mission.modsetVersion, version))
    const n = Number(uses?.n ?? 0)
    if (n) throw new ServiceError(`${version} ist bei ${n} ${n === 1 ? 'Mission' : 'Missionen'} eingetragen und bleibt deshalb.`, 409)
    const res = await tx.delete(s.modsetVersion).where(eq(s.modsetVersion.version, version))
    if (!res[0].affectedRows) throw new ServiceError('Version nicht gefunden.', 404)
    await tx.insert(s.auditLog).values({ actorId: actor.id, action: 'modset.version.delete', entity: 'modset', entityId: null, data: { version } })
  })
}

/** Eingaben säubern: Leerraum weg, IDs ohne Leerzeichen, leerer Compat-Name wird zum Standardnamen */
export function cleanModset(m: ModsetContent): ModsetContent {
  const t = (x: string) => x.trim()
  return {
    version: t(m.version),
    coreName: t(m.coreName),
    additionalName: t(m.additionalName),
    core: m.core.map(c => ({ name: t(c.name), workshopId: t(c.workshopId), featured: !!c.featured })),
    dlcs: m.dlcs.map(d => ({ name: t(d.name), appId: t(d.appId), compatId: t(d.compatId), compatName: t(d.compatName) || (t(d.compatId) ? compatNameFor(t(d.name)) : '') })),
    groups: m.groups.map(g => ({
      name: t(g.name),
      exactlyOne: g.exactlyOne,
      options: g.options.map(o => ({ name: t(o.name), workshopId: t(o.workshopId), description: t(o.description), warning: t(o.warning), defaultOn: o.defaultOn, featured: !!o.featured, deps: o.deps.map(x => ({ name: t(x.name), workshopId: t(x.workshopId) })) })),
    })),
  }
}

export interface SaveModsetInput extends ModsetContent {
  /** Version beim Öffnen des Editors; weicht sie ab, hat jemand anderes inzwischen gespeichert */
  baseVersion: string
}

/**
 * Modset speichern (LX-10, LX-13). Prüft Namen und IDs, erkennt gleichzeitige Änderungen über die Version beim Öffnen,
 * setzt die neue Version und vermerkt die Änderung im Änderungsprotokoll.
 */
export async function saveModset(db: Database, actor: Actor, input: SaveModsetInput, now = new Date()) {
  const next = cleanModset(input)
  const bad = modsetIssues(next)
  if (bad.length) throw new ServiceError(`Bitte prüfen: ${bad.slice(0, 4).join(', ')}${bad.length > 4 ? ' …' : ''} – Name und Workshop-/App-ID (nur Ziffern) nötig.`)
  const result = await db.transaction(async (tx: Tx) => {
    const old = await loadModset(tx)
    if (old.exists && old.version !== input.baseVersion.trim()) {
      throw new ServiceError(`Das Modset wurde inzwischen geändert (jetzt ${old.version}). Bitte neu laden und die Änderungen erneut eintragen.`, 409)
    }
    /* Ist die Version beim Öffnen unverändert geblieben, entscheidet SemVer; sonst gilt die Hand-Version */
    const v = nextModsetVersion(old, { ...next, version: next.version === input.baseVersion.trim() ? old.version : next.version })
    if (!v) throw new ServiceError(`Die Version „${old.version}“ ist keine SemVer-Version. Bitte von Hand setzen (z. B. v2.1.0).`)
    const saved = { ...next, version: v.version }
    if (saved.version !== old.version && await loadModsetVersion(tx, saved.version)) {
      throw new ServiceError(`Die Version ${saved.version} gibt es schon im Archiv. Bitte eine neue Versionsnummer setzen.`, 409)
    }
    await saveStoredModset(tx, saved, { updatedOn: berlinDate(now), updatedById: actor.id })
    const optional = saved.groups.reduce((a, g) => a + g.options.length, 0)
    const reason = v.manual ? ' (von Hand)' : v.plan.kind ? ` (${SEMVER_LABEL[v.plan.kind]}: ${v.plan.why})` : ''
    const text = `Modset aktualisiert: ${old.version}${old.version !== saved.version ? ` → ${saved.version}` : ''}${reason} · ${saved.core.length} Kern-Mods, ${optional} optionale`
    await tx.insert(s.grantLog).values({ actorId: actor.id, text: text.slice(0, 512), data: { modset: saved.version, from: old.version } })
    await tx.insert(s.auditLog).values({ actorId: actor.id, action: 'modset.save', entity: 'modset', entityId: null, data: { from: old.version, to: saved.version, kind: v.manual ? 'manual' : v.plan.kind } })
    return { version: saved.version, from: old.version }
  })
  invalidateFeaturedMods()
  return result
}
