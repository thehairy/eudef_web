/**
 * Vorgestellte Mods für die Landingpage: Auswahl im Modset-Editor (`featured`), Titel und Beschreibung aus dem
 * Steam Workshop. Steam wird nur vom Server gefragt (keine Verbindung vom Browser der Besucher zu Steam) und das
 * Ergebnis in `workshop_info` zwischengespeichert, erneuert nach einem Tag. Ohne Steam gibt es den Namen ohne Text.
 */
import { inArray, loadStoredModset, schema as s } from '@eudef/db'
import { featuredMods, workshopSummary } from '@eudef/domain'
import type { Db } from './people.ts'

const MAX_AGE_MS = 24 * 60 * 60 * 1000
const TIMEOUT_MS = 5000

export interface WorkshopDetails {
  workshopId: string
  title: string
  description: string
  found: boolean
}

/** Steam Web API ISteamRemoteStorage/GetPublishedFileDetails (ohne Schlüssel, POST mit Formular) */
export async function fetchWorkshopDetails(apiBase: string, ids: readonly string[]): Promise<WorkshopDetails[]> {
  if (!ids.length) return []
  const form = new URLSearchParams({ itemcount: String(ids.length) })
  ids.forEach((id, i) => form.set(`publishedfileids[${i}]`, id))
  const res = await fetch(`${apiBase}/ISteamRemoteStorage/GetPublishedFileDetails/v1/`, { method: 'POST', body: form, signal: AbortSignal.timeout(TIMEOUT_MS) })
  if (!res.ok) throw new Error(`Steam antwortet mit ${res.status}`)
  const body = await res.json() as { response?: { publishedfiledetails?: { publishedfileid?: string, result?: number, title?: string, description?: string }[] } }
  const rows = body.response?.publishedfiledetails ?? []
  return ids.map((id) => {
    const r = rows.find(x => String(x.publishedfileid) === id)
    const found = r?.result === 1
    return { workshopId: id, title: found ? String(r?.title ?? '').slice(0, 255) : '', description: found ? String(r?.description ?? '').slice(0, 20000) : '', found }
  })
}

export interface FeaturedMod {
  name: string
  workshopId: string
  /** Kurzfassung der Workshop-Beschreibung; leer, solange Steam nichts geliefert hat */
  summary: string
}

/** Vorgestellte Mods mit Workshop-Text; fehlende oder veraltete Einträge werden bei Steam nachgeladen (Fehler: alter Stand) */
export async function loadFeaturedMods(db: Db, apiBase: string, now = new Date()): Promise<FeaturedMod[]> {
  const m = await loadStoredModset(db)
  if (!m) return []
  const list = featuredMods(m)
  if (!list.length) return []
  const ids = list.map(x => x.workshopId)
  const cached = new Map((await db.select().from(s.workshopInfo).where(inArray(s.workshopInfo.workshopId, ids))).map(r => [r.workshopId, r]))
  const stale = ids.filter(id => !cached.has(id) || now.getTime() - cached.get(id)!.fetchedAt.getTime() > MAX_AGE_MS)
  if (stale.length) {
    try {
      for (const d of await fetchWorkshopDetails(apiBase, stale)) {
        const row = { workshopId: d.workshopId, title: d.title, description: d.description, found: d.found, fetchedAt: now }
        await db.insert(s.workshopInfo).values(row).onDuplicateKeyUpdate({ set: { title: row.title, description: row.description, found: row.found, fetchedAt: now } })
        cached.set(d.workshopId, row)
      }
    }
    catch (error) {
      console.error('[workshop]', error instanceof Error ? error.message : error)
    }
  }
  return list.map((x) => {
    const c = cached.get(x.workshopId)
    return { name: x.name, workshopId: x.workshopId, summary: c?.found ? workshopSummary(c.description) : '' }
  })
}

/* Zwischenspeicher je Prozess; Speichern des Modsets leert ihn, damit die Landingpage die Auswahl sofort zeigt */
const CACHE_MS = 5 * 60 * 1000
let cache: { at: number, value: Promise<FeaturedMod[]> } | null = null

export function cachedFeaturedMods(db: Db, apiBase: string): Promise<FeaturedMod[]> {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.value
  const value = loadFeaturedMods(db, apiBase)
  cache = { at: Date.now(), value }
  value.catch(() => (cache = null))
  return value
}

export function invalidateFeaturedMods() {
  cache = null
}
