/**
 * Abarbeiten der Outbox (Tabelle `outbox`), bisher nur Discord-DMs (`discord.dm`).
 * Ohne Bot-Token bleibt nichts liegen: DMs, die länger als einen Tag warten, verfallen.
 */
import { and, asc, eq, lte, schema as s } from '@eudef/db'
import { type DiscordConfig, sendDirectMessage } from './discord.ts'
import type { Db } from './people.ts'

const MAX_ATTEMPTS = 5
const STALE_MS = 24 * 3_600_000

export async function processOutbox(db: Db, cfg: DiscordConfig, now = new Date(), send = sendDirectMessage) {
  const rows = await db.select().from(s.outbox)
    .where(and(eq(s.outbox.status, 'pending'), eq(s.outbox.kind, 'discord.dm'), lte(s.outbox.runAfter, now)))
    .orderBy(asc(s.outbox.id)).limit(20)
  let sent = 0
  let failed = 0
  for (const row of rows) {
    const { discordId, content } = row.payload as { discordId?: string, content?: string }
    const stale = now.getTime() - row.createdAt.getTime() > STALE_MS
    if (!discordId || !content || (!cfg.botToken && stale)) {
      await db.update(s.outbox).set({ status: 'failed', lastError: cfg.botToken ? 'Ungültiger Auftrag' : 'Kein Bot-Token gesetzt', processedAt: now }).where(eq(s.outbox.id, row.id))
      failed++
      continue
    }
    if (!cfg.botToken) continue
    try {
      await send(cfg, discordId, content)
      await db.update(s.outbox).set({ status: 'done', attempts: row.attempts + 1, processedAt: now, lastError: null }).where(eq(s.outbox.id, row.id))
      sent++
    }
    catch (e) {
      const attempts = row.attempts + 1
      const giveUp = attempts >= MAX_ATTEMPTS || stale
      await db.update(s.outbox).set({
        status: giveUp ? 'failed' : 'pending',
        attempts,
        lastError: e instanceof Error ? e.message.slice(0, 500) : String(e),
        // Wartezeit wächst: 2, 4, 8, 16 Minuten
        runAfter: new Date(now.getTime() + 2 ** attempts * 60_000),
        processedAt: giveUp ? now : null,
      }).where(eq(s.outbox.id, row.id))
      if (giveUp) failed++
    }
  }
  return { sent, failed }
}
