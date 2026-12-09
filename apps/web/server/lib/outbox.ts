/**
 * Abarbeiten der Outbox (Tabelle `outbox`) im Minutentakt (Job discord:outbox):
 * - `discord.dm`: Direktnachricht (personenbezogene Nachrichten, siehe discord-messages.ts sendPersonal)
 * - `discord.post`: Nachricht in einen Channel (Changelog, „Server offen“); Channel steht im Auftrag oder kommt aus den Einstellungen
 * - `discord.sanction`: fällige Sanktions-Nachricht (personnel-messages.ts); wird erst jetzt gebaut und als `discord.dm`
 *   bzw. `discord.post` weitergereicht, eine inzwischen zurückgenommene Sanktion fällt weg
 * - `discord.slotsOpened`: gesammelte „Slots geöffnet“ einer Mission (slots-opened.ts)
 * - `discord.personnel`: Personalankündigung; alle fälligen Einträge gehen gesammelt als eine Nachricht raus
 *   (nach einer Mission also ein Post mit allen Beförderungen statt vieler einzelner)
 *
 * Bot aus (Hauptschalter) oder ohne Token: Aufträge bleiben liegen und verfallen nach einem Tag.
 */
import { and, asc, eq, inArray, isNotNull, lte, schema as s } from '@eudef/db'
import type { DiscordRuntime } from './discord-settings.ts'
import { type BotConfig, type Fetcher, type MessageInput, postMessage, sendDirect } from './discord-bot.ts'
import { buildMessage, hasContent, messageConfig } from './discord-messages.ts'
import type { Db } from './people.ts'

const MAX_ATTEMPTS = 5
const STALE_MS = 24 * 3_600_000

export const OUTBOX_KINDS = ['discord.dm', 'discord.post', 'discord.personnel', 'discord.sanction', 'discord.slotsOpened'] as const

export interface PostPayload {
  /** 'changelog' = `channelId` aus der Nachricht, sonst Changelog-Channel aus den Einstellungen; sonst `channelId` */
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
  /** Begründung, wie eingetragen (nur Beförderungen; leer = ohne) */
  reason?: string
  /** Wer die Begründung eingetragen hat */
  reasonBy?: string
}

/** „Begründung – von X“ bzw. nur eins davon; leer ohne Begründung */
function reasonText(p: PersonnelPayload): string {
  if (!p.reason) return ''
  return p.reasonBy ? `${p.reason} – von ${p.reasonBy}` : p.reason
}

/** Zeile der Personalankündigung */
export function personnelLine(p: PersonnelPayload, discordId?: string): string {
  const who = `**${p.callsign}**${discordId ? ` (<@${discordId}>)` : ''}`
  if (p.kind === 'demotion') return `• ${who} wurde zum **${p.to}** degradiert (bisher ${p.from}).`
  if (p.kind === 'revert') return `• Degradierung von ${who} zurückgenommen: wieder **${p.to}** (bisher ${p.from}).`
  const why = reasonText(p)
  return `• ${who} wurde zum **${p.to}** befördert${why ? ` (${why})` : ''} (bisher ${p.from}).`
}

/** Platzhalter der Personalankündigung: {liste} für den Sammel-Post; {name}, {rang_alt} … nur bei einer Person */
export function personnelVars(items: PersonnelPayload[], discordIds: Map<number, string> = new Map(), single = false): Record<string, string> {
  const liste = items.map(p => personnelLine(p, discordIds.get(p.memberId))).join('\n')
  const one = single ? items[0] : undefined
  const art = (k?: PersonnelPayload['kind']) => (k === 'demotion' ? 'degradiert' : k === 'revert' ? 'Degradierung zurückgenommen' : 'befördert')
  return {
    liste: liste.length > 3800 ? `${liste.slice(0, 3790)}\n…` : liste,
    name: one?.callsign ?? '',
    erwaehnung: '',
    rang_alt: one?.from ?? '',
    rang_neu: one?.to ?? '',
    art: one ? art(one.kind) : '',
    grund: one ? reasonText(one) : '',
    grund_text: one?.reason ?? '',
    grund_von: one?.reason ? one.reasonBy ?? '' : '',
  }
}

/** Bestätigt verknüpfte Discord-Konten der Mitglieder */
async function confirmedDiscordIds(db: Db, memberIds: number[]): Promise<Map<number, string>> {
  if (!memberIds.length) return new Map()
  const rows = await db.select({ memberId: s.externalIdentity.memberId, discordId: s.externalIdentity.externalId }).from(s.externalIdentity)
    .where(and(eq(s.externalIdentity.provider, 'discord'), isNotNull(s.externalIdentity.confirmedAt), inArray(s.externalIdentity.memberId, [...new Set(memberIds)])))
  return new Map(rows.map(r => [r.memberId, r.discordId]))
}

export async function enqueuePost(db: Db, payload: PostPayload, now = new Date()) {
  await db.insert(s.outbox).values({ kind: 'discord.post', payload: payload as unknown as Record<string, unknown>, runAfter: now, createdAt: now })
}

export interface OutboxDeps {
  send?: (cfg: BotConfig, userId: string, msg: MessageInput) => Promise<unknown>
  fetcher?: Fetcher
}

type Row = typeof s.outbox.$inferSelect

export async function processOutbox(db: Db, rt: DiscordRuntime, now = new Date(), deps: OutboxDeps = {}) {
  const send = deps.send ?? ((c: BotConfig, id: string, m: MessageInput) => sendDirect(c, id, m, deps.fetcher))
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
    if (row.kind === 'discord.slotsOpened') {
      try {
        const { slotsOpenedMessage } = await import('./slots-opened.ts')
        const out = await slotsOpenedMessage(db, row.payload as never, rt.settings.missions.pingRoleId)
        if (out) {
          await postMessage({ apiBase: cfg.apiBase, botToken: cfg.botToken }, out.channelId, out.message, deps.fetcher)
          sent++
        }
        await done([row.id])
      }
      catch (e) {
        await retry([row], e)
      }
      continue
    }
    if (row.kind === 'discord.sanction') {
      try {
        const { deliverSanctionMessage } = await import('./personnel-messages.ts')
        // Zurückgenommen oder ausgeschaltet: erledigt ohne Nachricht
        await deliverSanctionMessage(db, row.payload as unknown as { memberId: number, recordId: number }, now)
        await done([row.id])
      }
      catch (e) {
        await retry([row], e)
      }
      continue
    }
    try {
      if (row.kind === 'discord.dm') {
        // Ältere Aufträge tragen nur `content`
        const { discordId, content, message } = row.payload as { discordId?: string, content?: string, message?: MessageInput }
        const msg: MessageInput | null = message ?? (content ? { content } : null)
        if (!discordId || !msg || !hasContent(msg)) {
          await drop(row, 'Ungültiger Auftrag')
          continue
        }
        await send({ apiBase: cfg.apiBase, botToken: cfg.botToken }, discordId, msg)
      }
      else {
        const p = row.payload as unknown as PostPayload
        const channelId = p.target === 'changelog' ? p.channelId || rt.settings.changelog.channelId : p.channelId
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
    const tpl = await messageConfig(db, 'person.personnel')
    // Channel aus der Nachricht, sonst der Personalankündigung
    const channelId = tpl?.channelId || target.channelId
    if (!channelId) {
      for (const row of personnel) await drop(row, 'Kein Channel für die Personalankündigung eingestellt')
    }
    else {
      const items = personnel.map(r => r.payload as unknown as PersonnelPayload)
      try {
        const ids = target.mentionMembers ? await confirmedDiscordIds(db, items.map(i => i.memberId)) : new Map<number, string>()
        const msg = tpl
          ? buildMessage(tpl, personnelVars(items, ids), { pingRoleId: target.pingRoleId || undefined, mentionUserIds: [...ids.values()] })
          : null
        // Inzwischen ausgeschaltet: liegen lassen bringt nichts, also erledigt ohne Post
        if (msg && hasContent(msg)) await postMessage({ apiBase: cfg.apiBase, botToken: cfg.botToken }, channelId, msg, deps.fetcher)
        await done(personnel.map(r => r.id))
        if (msg) sent += personnel.length
      }
      catch (e) {
        await retry(personnel, e)
      }
    }
  }
  return { sent, failed }
}
