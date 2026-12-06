/**
 * TeamSpeak-Abgleich (Job `teamspeak:sync`, jede Minute):
 * 1. Stand des Servers sichern: wer online ist, in welchem Channel, Channelbaum und Servergruppen (für Dashboard und
 *    Adminpanel). Gespeichert wird nur der Rufname verknüpfter Mitglieder bzw. der TS-Name, keine UIDs Fremder.
 * 2. Servergruppen nach `role_mapping` (target 'teamspeak') setzen. Verwaltet werden nur zugeordnete Gruppen und
 *    die, die der Abgleich früher gesetzt hat; alle anderen Gruppen (z. B. Admin, Gast) bleiben unangetastet.
 *    Online-Clients werden jedes Mal gegen ihre echten Gruppen geprüft (manuelle Änderungen im TS werden korrigiert),
 *    Offline-Clients nur, wenn sich ihr Soll seit dem letzten Abgleich geändert hat (spart Befehle, Flood-Schutz).
 */
import { and, eq, inArray, isNotNull, schema as s } from '@eudef/db'
import type { Db } from '../people.ts'
import { desiredExternalIds, diffRoles, loadMappings, managedExternalIds } from '../role-sync.ts'
import { loadTsConfig, missingConnection, TS_PRESENCE_KEY, type TsEnvDefaults } from './config.ts'
import { type Connector, openSession, type TsChannel, type TsGroup } from './session.ts'

/** Höchstens so viele Gruppen-Änderungen je Lauf; der Rest folgt beim nächsten Takt */
export const MAX_WRITES_PER_RUN = 40

export interface PresenceClient {
  name: string
  /** Verknüpftes Mitglied */
  memberId: number | null
  channelId: number
  away: boolean
  muted: boolean
}

export interface PresenceSnapshot {
  at: string
  serverName?: string
  channels: TsChannel[]
  groups: TsGroup[]
  clients: PresenceClient[]
}

export interface SyncResult {
  status: 'disabled' | 'incomplete' | 'ok'
  online?: number
  added?: number
  removed?: number
  errors?: number
  pending?: number
}

const sameSet = (a: readonly string[], b: ReadonlySet<string>) => a.length === b.size && a.every(x => b.has(x))

export async function runTeamspeakSync(db: Db, env: TsEnvDefaults, now = new Date(), connect: Connector = openSession): Promise<SyncResult> {
  const cfg = await loadTsConfig(db, env)
  if (!cfg.enabled) return { status: 'disabled' }
  if (missingConnection(cfg)) return { status: 'incomplete' }

  const session = await connect(cfg)
  try {
    const [clients, channels, groups] = [await session.clients(), await session.channels(), await session.groups()]

    const links = await db.select({ uid: s.externalIdentity.externalId, memberId: s.externalIdentity.memberId, displayName: s.externalIdentity.displayName })
      .from(s.externalIdentity).where(and(eq(s.externalIdentity.provider, 'teamspeak'), isNotNull(s.externalIdentity.confirmedAt)))
    const memberOfUid = new Map(links.map(l => [l.uid, l.memberId]))
    const linkedIds = [...new Set(links.map(l => l.memberId))]
    const callsigns = new Map((linkedIds.length
      ? await db.select({ id: s.member.id, callsign: s.member.callsign }).from(s.member).where(inArray(s.member.id, linkedIds))
      : []).map(m => [m.id, m.callsign]))

    /* 1. Stand sichern */
    const snapshot: PresenceSnapshot = {
      at: now.toISOString(),
      channels,
      groups,
      clients: clients.map((c) => {
        const memberId = memberOfUid.get(c.uid) ?? null
        return { name: (memberId && callsigns.get(memberId)) || c.nickname, memberId, channelId: c.cid, away: c.away, muted: c.inputMuted || c.outputMuted }
      }),
    }
    await db.insert(s.setting).values({ key: TS_PRESENCE_KEY, value: snapshot })
      .onDuplicateKeyUpdate({ set: { value: snapshot } })

    /* 2. Servergruppen */
    const mappings = await loadMappings(db, 'teamspeak')
    const existing = new Set(groups.map(g => g.id))
    // Zuordnungen auf gelöschte Gruppen ignorieren, sonst scheitert jeder Lauf am selben Befehl
    const managed = new Set([...managedExternalIds(mappings)].filter(id => existing.has(id)))
    const desired = await desiredExternalIds(db, 'teamspeak', linkedIds)
    const states = new Map((await db.select().from(s.tsClient)).map(r => [r.uid, r]))
    const onlineByUid = new Map(clients.map(c => [c.uid, c]))

    let writes = 0
    let added = 0
    let removed = 0
    let errors = 0
    let pending = 0
    const uids = new Set([...memberOfUid.keys(), ...states.keys()])
    for (const uid of uids) {
      const memberId = memberOfUid.get(uid)
      const want = new Set([...(memberId ? desired.get(memberId) ?? [] : [])].filter(id => existing.has(id)))
      const state = states.get(uid)
      const online = onlineByUid.get(uid)
      const applied = (state?.applied ?? []).filter(id => existing.has(id))
      const cldbid = online?.cldbid || state?.cldbid
      if (!cldbid) continue
      if (!online && state && sameSet(applied, want)) {
        if (!memberId) await db.delete(s.tsClient).where(eq(s.tsClient.uid, uid))
        continue
      }
      if (writes >= MAX_WRITES_PER_RUN) {
        pending++
        continue
      }
      let error: string | null = null
      try {
        const current = online ? online.groups : await session.groupsOf(cldbid)
        const diff = diffRoles(current, want, managed, applied)
        for (const id of diff.remove) {
          await session.removeGroup(id, cldbid)
          removed++
          writes++
        }
        for (const id of diff.add) {
          await session.addGroup(id, cldbid)
          added++
          writes++
        }
      }
      catch (e) {
        error = e instanceof Error ? e.message.slice(0, 500) : String(e)
        errors++
      }
      if (!memberId && !error) {
        await db.delete(s.tsClient).where(eq(s.tsClient.uid, uid))
        continue
      }
      const values = { cldbid, applied: error ? applied : [...want].sort(), appliedAt: error ? state?.appliedAt ?? null : now, lastError: error }
      await db.insert(s.tsClient).values({ uid, ...values }).onDuplicateKeyUpdate({ set: values })
    }
    if (errors) console.warn(`[teamspeak:sync] ${errors} Konten nicht abgeglichen (siehe Adminpanel → Verbindungen → TeamSpeak)`)
    return { status: 'ok', online: clients.length, added, removed, errors, pending }
  }
  finally {
    session.close()
  }
}
