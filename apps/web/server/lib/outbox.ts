/**
 * Abarbeiten der Outbox (Tabelle `outbox`) im Minutentakt (Job discord:outbox):
 * - `discord.dm`: Direktnachricht (Gesprächstermine)
 * - `discord.post`: Nachricht in einen Channel (Changelog, „Server offen“); Channel steht im Auftrag oder kommt aus den Einstellungen
 * - `discord.personnel`: Personalankündigung; alle fälligen Einträge gehen gesammelt als eine Nachricht raus
 *   (nach einer Mission also ein Post mit allen Beförderungen statt vieler einzelner)
 *
 * Bot aus (Hauptschalter) oder ohne Token: Aufträge bleiben liegen und verfallen nach einem Tag.
 */
import { and, asc, eq, inArray, lte, schema as s } from '@eudef/db'
import type { DiscordRuntime } from './discord-settings.ts'
import { type Fetcher, type MessageInput, postMessage } from './discord-bot.ts'
import { type DiscordConfig, sendDirectMessage } from './discord.ts'
import type { Db } from './people.ts'

const MAX_ATTEMPTS = 5
const STALE_MS = 24 * 3_600_000

export const OUTBOX_KINDS = ['discord.dm', 'discord.post', 'discord.personnel'] as const

export interface PostPayload {
  /** 'changelog' = Changelog-Channel aus den Einstellungen; sonst `channelId` */
  target: 'changelog' | 'channel'
  channelId?: string
  message: MessageInput
  /** Nach Erfolg vermerken, z. B. changelog_entry.discord_posted_at */
  changelogId?: number
}

export interface PersonnelPayload {
  memberId: number
  callsign: string
  from: string
  to: string
  /** Fehlt bei Aufträgen von vor der Einführung der Degradierungen: dann Beförderung */
  kind?: 'promotion' | 'demotion' | 'revert'
}

/** Zeile der Personalankündigung */
export function personnelLine(p: PersonnelPayload): string {
  if (p.kind === 'demotion') return `• **${p.callsign}** wurde zum **${p.to}** degradiert (bisher ${p.from}).`
  if (p.kind === 'revert') return `• Degradierung von **${p.callsign}** zurückgenommen: wieder **${p.to}** (bisher ${p.from}).`
  return `• **${p.callsign}** wurde zum **${p.to}** befördert (bisher ${p.from}).`
}

export function personnelMessage(items: PersonnelPayload[]): string {
  return [`**Personalankündigung**`, ...items.map(personnelLine)].join('\n').slice(0, 2000)
}

export async function enqueuePost(db: Db, payload: PostPayload, now = new Date()) {
  await db.insert(s.outbox).values({ kind: 'discord.post', payload: payload as unknown as Record<string, unknown>, runAfter: now, createdAt: now })
}

export interface OutboxDeps {
  send?: (cfg: DiscordConfig, userId: string, content: string) => Promise<void>
  fetcher?: Fetcher
}

type Row = typeof s.outbox.$inferSelect

export async function processOutbox(db: Db, rt: DiscordRuntime, now = new Date(), deps: OutboxDeps = {}) {
  const send = deps.send ?? sendDirectMessage
  const rows = await db.select().from(s.outbox)
    .where(and(eq(s.outbox.status, 'pending'), inArray(s.outbox.kind, [...OUTBOX_KINDS]), lte(s.outbox.runAfter, now)))
    .orderBy(asc(s.outbox.id)).limit(50)
  const cfg = rt.config
  let sent = 0
  let failed = 0

  const done = (ids: number[]) => db.update(s.outbox).set({ status: 'done', processedAt: now, lastError: null }).where(inArray(s.outbox.id, ids))
  const drop = async (row: Row, why: string) => {
    await db.update(s.outbox).set({ status: 'failed', lastError: why, processedAt: now }).where(eq(s.outbox.id, row.id))
    failed++
  }
  const retry = async (list: Row[], e: unknown) => {
    for (const row of list) {
      const attempts = row.attempts + 1
      const giveUp = attempts >= MAX_ATTEMPTS || now.getTime() - row.createdAt.getTime() > STALE_MS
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

  const personnel: Row[] = []
  for (const row of rows) {
    const stale = now.getTime() - row.createdAt.getTime() > STALE_MS
    if (!rt.botActive) {
      if (stale) await drop(row, cfg.botToken ? 'Discord-Bot im Adminpanel ausgeschaltet' : 'Kein Bot-Token gesetzt')
      continue
    }
    if (row.kind === 'discord.personnel') {
      personnel.push(row)
      continue
    }
    try {
      if (row.kind === 'discord.dm') {
        const { discordId, content } = row.payload as { discordId?: string, content?: string }
        if (!discordId || !content) {
          await drop(row, 'Ungültiger Auftrag')
          continue
        }
        await send(cfg, discordId, content)
      }
      else {
        const p = row.payload as unknown as PostPayload
        const channelId = p.target === 'changelog' ? rt.settings.changelog.channelId : p.channelId
        if (!channelId || !p.message) {
          await drop(row, 'Kein Channel eingestellt')
          continue
        }
        await postMessage({ apiBase: cfg.apiBase, botToken: cfg.botToken }, channelId, p.message, deps.fetcher)
        if (p.changelogId) await db.update(s.changelogEntry).set({ discordPostedAt: now }).where(eq(s.changelogEntry.id, p.changelogId))
      }
      await done([row.id])
      sent++
    }
    catch (e) {
      await retry([row], e)
    }
  }

  if (personnel.length) {
    const target = rt.settings.personnel
    if (!target.channelId) {
      for (const row of personnel) await drop(row, 'Kein Channel für die Personalankündigung eingestellt')
    }
    else {
      const items = personnel.map(r => r.payload as unknown as PersonnelPayload)
      try {
        await postMessage({ apiBase: cfg.apiBase, botToken: cfg.botToken }, target.channelId, { content: personnelMessage(items), pingRoleId: target.pingRoleId || undefined }, deps.fetcher)
        await done(personnel.map(r => r.id))
        sent += personnel.length
      }
      catch (e) {
        await retry(personnel, e)
      }
    }
  }
  return { sent, failed }
}
