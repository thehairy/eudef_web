/*
 * Live-Aktualisierung, Server-Seite (Regeln und Bereiche: @eudef/domain live.ts). Zähler je Bereich in live_rev:
 * `bumpLive` zählt hoch (Plugin live-rev.ts nach jeder erfolgreichen Änderung, dazu einzelne Jobs), `readLive`
 * liefert den Stand für GET /api/live.
 */
import { eq, inArray, schema as s, sql } from '@eudef/db'
import type { Db } from './people.ts'

export async function bumpLive(db: Db, scopes: readonly string[], now = new Date()): Promise<void> {
  const list = [...new Set(scopes)]
  if (!list.length) return
  await db.insert(s.liveRev)
    .values(list.map(scope => ({ scope, rev: 1, updatedAt: now })))
    .onDuplicateKeyUpdate({ set: { rev: sql`${s.liveRev.rev} + 1`, updatedAt: now } })
}

/** Stand je Bereich; Bereiche ohne Zeile (noch nie geändert) stehen auf 0 */
export async function readLive(db: Db, scopes: readonly string[]): Promise<Record<string, number>> {
  const out: Record<string, number> = Object.fromEntries(scopes.map(k => [k, 0]))
  if (!scopes.length) return out
  const rows = await db.select({ scope: s.liveRev.scope, rev: s.liveRev.rev }).from(s.liveRev).where(inArray(s.liveRev.scope, [...scopes]))
  for (const r of rows) out[r.scope] = r.rev
  return out
}

/** Mission eines Galerie-Bildes (für Änderungen über /api/gallery/<bild>) */
export async function missionOfImage(db: Db, imageId: number): Promise<number | null> {
  const [row] = await db.select({ missionId: s.galleryImage.missionId }).from(s.galleryImage).where(eq(s.galleryImage.id, imageId)).limit(1)
  return row?.missionId ?? null
}
