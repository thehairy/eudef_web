/*
 * Vorschaubild der Lagekarte (PLANOPS). Der Server holt es selbst und liefert es aus, damit Betrachter beim Öffnen
 * des Briefings keinen Kontakt zu PLANOPS haben (Datenschutz: erst die Live-Karte lädt nach Klick von dort).
 * Zwischengespeichert im Speicher des Prozesses, 30 Minuten je Karte und Phase; „Vorschau neu holen“ überspringt
 * den Speicher. Klappt der Abruf nicht, zeigt die Seite das Kartenbild bzw. die hochgeladenen Anlagen.
 */
import { eq, schema as s } from '@eudef/db'
import { blockVisibleTo, normalizeBriefing, parsePlanopsLink, PLANOPS_ORIGIN, planopsPreviewUrl, type PlanopsRef } from '@eudef/domain'
import { sniffImage } from './briefing-attachments.ts'
import { blockViewerOf } from './briefing-visibility.ts'
import { loadMissionState } from './mission-data.ts'
import { ServiceError } from './member-admin.ts'
import type { Db } from './people.ts'

export const PREVIEW_TTL_MS = 30 * 60 * 1000
const MAX_BYTES = 6 * 1024 * 1024
const MAX_ENTRIES = 60
const TIMEOUT_MS = 30_000

interface Entry { at: number, mime: string, data: Buffer }
const cache = new Map<string, Entry>()
const inflight = new Map<string, Promise<Entry>>()

export type Fetcher = (url: string, init: { signal: AbortSignal, headers: Record<string, string> }) => Promise<Response>

/** Bild bei PLANOPS holen und prüfen (nur echte PNG/JPEG/WebP, Größe begrenzt) */
async function download(ref: PlanopsRef, phase: number | null, fetcher: Fetcher, base: string): Promise<Entry> {
  let res: Response
  const url = planopsPreviewUrl(ref, 1024, phase).replace(PLANOPS_ORIGIN, base.replace(/\/+$/, ''))
  try {
    res = await fetcher(url, { signal: AbortSignal.timeout(TIMEOUT_MS), headers: { 'Accept': 'image/*', 'User-Agent': 'EUDEF-Portal (Lagekarte)' } })
  }
  catch {
    throw new ServiceError('PLANOPS ist gerade nicht erreichbar.', 502)
  }
  if (res.status === 403 || res.status === 401) throw new ServiceError('PLANOPS verweigert den Zugriff. Ist der Nur-lesen-Link noch gültig?', 502)
  if (!res.ok) throw new ServiceError(`PLANOPS hat kein Vorschaubild geliefert (${res.status}).`, 502)
  const data = Buffer.from(await res.arrayBuffer())
  if (data.length > MAX_BYTES) throw new ServiceError('Das Vorschaubild von PLANOPS ist zu groß.', 502)
  const mime = sniffImage(data)
  if (!mime) throw new ServiceError('PLANOPS hat kein Bild geliefert.', 502)
  return { at: Date.now(), mime, data }
}

/** Vorschaubild aus dem Speicher oder frisch von PLANOPS; gleichzeitige Abrufe derselben Karte teilen sich einen */
export async function planopsPreview(ref: PlanopsRef, phase: number | null, opts: { refresh?: boolean, fetcher?: Fetcher, now?: number, base?: string } = {}): Promise<Entry> {
  const key = `${ref.id}|${ref.token}|${phase ?? ''}`
  const now = opts.now ?? Date.now()
  const hit = cache.get(key)
  if (hit && !opts.refresh && now - hit.at < PREVIEW_TTL_MS) return hit
  const running = inflight.get(key)
  if (running) return running
  const p = download(ref, phase, opts.fetcher ?? ((u, i) => fetch(u, i)), opts.base ?? PLANOPS_ORIGIN)
    .then((e) => {
      cache.delete(key)
      cache.set(key, e)
      while (cache.size > MAX_ENTRIES) cache.delete(cache.keys().next().value!)
      return e
    })
    .finally(() => inflight.delete(key))
  inflight.set(key, p)
  return p
}

/** Nur für Tests */
export function clearPreviewCache() {
  cache.clear()
  inflight.clear()
}

/**
 * Lagekarte einer Mission; `guest` = nur, wenn sie für die Gastansicht freigegeben ist. `member` = Betrachter:
 * ist der Baustein „Lagekarte“ für ihn verborgen (Sichtbarkeit je Baustein, WUN-62), gibt es kein Bild.
 */
export async function missionMapRef(db: Db, missionId: number, opts: { guest?: boolean, member?: { memberId: number, permissions: readonly string[] } } = {}): Promise<PlanopsRef> {
  const [m] = await db.select({ status: s.mission.status }).from(s.mission).where(eq(s.mission.id, missionId))
  if (!m || (opts.guest && m.status !== 'published')) throw new ServiceError('Mission nicht gefunden.', 404)
  const [brief] = await db.select({ data: s.briefing.data }).from(s.briefing).where(eq(s.briefing.missionId, missionId))
  const b = normalizeBriefing(brief?.data ?? {})
  const map = b.map
  const ref = map ? parsePlanopsLink(map.view) : null
  if (!ref || (opts.guest && !map?.guest)) throw new ServiceError('Keine Lagekarte hinterlegt.', 404)
  const block = b.blocks?.find(x => x.t === 'karte' && x.on)
  if (block?.vis && (opts.guest || opts.member)) {
    const st = await loadMissionState(db, missionId)
    if (!st) throw new ServiceError('Mission nicht gefunden.', 404)
    // Gäste: die Freigabe der Karte zählt, eingeschränkte Sichtbarkeit (Wer, Ab, Teams) aber auch
    const w = opts.guest ? { ...blockViewerOf(st, { memberId: 0, permissions: [] }), all: false } : blockViewerOf(st, opts.member!)
    if (!blockVisibleTo(block, w)) throw new ServiceError('Keine Lagekarte hinterlegt.', 404)
  }
  return ref
}
