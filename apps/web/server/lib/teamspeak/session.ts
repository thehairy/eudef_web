/**
 * Eine angemeldete ServerQuery-Sitzung auf dem virtuellen Server und die wenigen Abfragen, die das Portal braucht.
 */
import type { TsConfig } from './config.ts'
import { type QueryRow, TsQuery, TsQueryError } from './query.ts'

export interface TsClientOnline {
  clid: number
  cldbid: number
  cid: number
  uid: string
  nickname: string
  groups: string[]
  away: boolean
  inputMuted: boolean
  outputMuted: boolean
}

export interface TsChannel {
  id: number
  parentId: number
  name: string
  order: number
}

export interface TsGroup {
  id: string
  name: string
}

/**
 * Reihenfolge wie im TeamSpeak-Client: aufsteigend nach sortid,
 * bei gleicher sortid nach Gruppen-ID.
 */
export function sortTsGroups<T extends { id: string, sortId: number }>(groups: T[]): T[] {
  return [...groups].sort((a, b) => a.sortId - b.sortId || Number(a.id) - Number(b.id))
}

/** Für Tests austauschbar */
export type Connector = (cfg: TsConfig) => Promise<TsSession>

export interface TsSession {
  clients: () => Promise<TsClientOnline[]>
  channels: () => Promise<TsChannel[]>
  groups: () => Promise<TsGroup[]>
  groupsOf: (cldbid: number) => Promise<string[]>
  addGroup: (sgid: string, cldbid: number) => Promise<void>
  removeGroup: (sgid: string, cldbid: number) => Promise<void>
  sendText: (clid: number, text: string) => Promise<void>
  serverName: () => Promise<string>
  close: () => void
}

const num = (v: string | undefined) => Number(v ?? 0) || 0
const bool = (v: string | undefined) => v === '1'

export function toClient(r: QueryRow): TsClientOnline {
  return {
    clid: num(r.clid),
    cldbid: num(r.client_database_id),
    cid: num(r.cid),
    uid: r.client_unique_identifier ?? '',
    nickname: r.client_nickname ?? '',
    groups: (r.client_servergroups ?? '').split(',').filter(Boolean),
    away: bool(r.client_away),
    inputMuted: bool(r.client_input_muted),
    outputMuted: bool(r.client_output_muted),
  }
}

export async function openSession(cfg: TsConfig): Promise<TsSession> {
  const q = await TsQuery.connect({ host: cfg.host, port: cfg.queryPort })
  try {
    await q.send('login', { client_login_name: cfg.queryUser, client_login_password: cfg.queryPassword })
    await q.send('use', { port: cfg.serverPort })
    // Name in der Clientliste; ist er vergeben (513), bleibt der Standardname
    await q.send('clientupdate', { client_nickname: cfg.nickname }).catch((e) => {
      if (!(e instanceof TsQueryError)) throw e
    })
  }
  catch (e) {
    q.close()
    throw e
  }
  return {
    async clients() {
      const rows = await q.send('clientlist', {}, ['uid', 'away', 'voice', 'groups'])
      // client_type 1 = ServerQuery (auch das Portal selbst)
      return rows.filter(r => r.client_type !== '1').map(toClient)
    },
    async channels() {
      const rows = await q.send('channellist')
      return rows.map(r => ({ id: num(r.cid), parentId: num(r.pid), name: r.channel_name ?? '', order: num(r.channel_order) }))
    },
    async groups() {
      const rows = await q.send('servergrouplist')
      // type 1 = normale Gruppen; 0 = Vorlagen, 2 = ServerQuery-Gruppen
      const list = rows.filter(r => r.type === '1' && r.sgid).map(r => ({ id: r.sgid!, name: r.name ?? '', sortId: num(r.sortid) }))
      return sortTsGroups(list).map(({ id, name }) => ({ id, name }))
    },
    async groupsOf(cldbid) {
      const rows = await q.send('servergroupsbyclientid', { cldbid })
      return rows.map(r => r.sgid ?? '').filter(Boolean)
    },
    async addGroup(sgid, cldbid) {
      await q.send('servergroupaddclient', { sgid, cldbid }).catch((e) => {
        // 2561 „duplicate entry“: schon drin
        if (!(e instanceof TsQueryError && e.id === 2561)) throw e
      })
    },
    async removeGroup(sgid, cldbid) {
      await q.send('servergroupdelclient', { sgid, cldbid }).catch((e) => {
        // 2563 „empty result set“ bzw. nicht Mitglied: schon draußen
        if (!(e instanceof TsQueryError && (e.id === 2563 || e.id === 1281))) throw e
      })
    },
    async sendText(clid, text) {
      await q.send('sendtextmessage', { targetmode: 1, target: clid, msg: text })
    },
    async serverName() {
      const [info] = await q.send('serverinfo')
      return info?.virtualserver_name ?? ''
    },
    close: () => q.close(),
  }
}

/** Channels samt Unterchannels (rekursiv) */
export function expandChannels(ids: readonly number[], channels: readonly TsChannel[], withSubchannels: boolean): Set<number> {
  const out = new Set(ids)
  if (!withSubchannels) return out
  let grew = true
  while (grew) {
    grew = false
    for (const c of channels) {
      if (!out.has(c.id) && out.has(c.parentId)) {
        out.add(c.id)
        grew = true
      }
    }
  }
  return out
}

/** Channels in der Reihenfolge des TS-Baums mit Tiefe (channel_order = ID des Vorgängers unter demselben Eltern-Channel) */
export function channelTree(channels: readonly TsChannel[]): (TsChannel & { depth: number })[] {
  const byParent = new Map<number, TsChannel[]>()
  for (const c of channels) byParent.set(c.parentId, [...(byParent.get(c.parentId) ?? []), c])
  const out: (TsChannel & { depth: number })[] = []
  const seen = new Set<number>()
  const walk = (parentId: number, depth: number) => {
    const kids = byParent.get(parentId) ?? []
    const ordered: TsChannel[] = []
    let prev = 0
    const left = new Set(kids)
    while (left.size) {
      const next = [...left].find(k => k.order === prev) ?? [...left][0]!
      ordered.push(next)
      left.delete(next)
      prev = next.id
    }
    for (const c of ordered) {
      if (seen.has(c.id)) continue
      seen.add(c.id)
      out.push({ ...c, depth })
      walk(c.id, depth + 1)
    }
  }
  walk(0, 0)
  for (const c of channels) if (!seen.has(c.id)) out.push({ ...c, depth: 0 })
  return out
}
