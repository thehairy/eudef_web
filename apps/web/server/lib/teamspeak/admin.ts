/**
 * Adminpanel 06.7 TeamSpeak: Stand der Anbindung, Servergruppen-Zuordnung (role_mapping, target 'teamspeak'),
 * In-Game-Channels und verknüpfte Konten.
 */
import { and, asc, eq, inArray, isNotNull, schema as s } from '@eudef/db'
import { ServiceError } from '../member-admin.ts'
import type { Db } from '../people.ts'
import { loadMappings } from '../role-sync.ts'
import { loadStoredTsSettings, loadTsConfig, missingConnection, publicTsSettings, type TsEnvDefaults } from './config.ts'
import { loadPresenceSnapshot } from './presence.ts'
import { channelTree, type Connector, openSession } from './session.ts'

export type MappingSource = 'rank' | 'career' | 'post' | 'orgUnit' | 'member'

export async function tsAdminData(db: Db, env: TsEnvDefaults) {
  const stored = await loadStoredTsSettings(db)
  const snap = await loadPresenceSnapshot(db)
  const [job] = await db.select().from(s.jobRun).where(eq(s.jobRun.name, 'teamspeak:sync'))
  const mappings = await loadMappings(db, 'teamspeak')

  const [tracks, ranks, careers, posts, units] = await Promise.all([
    db.select().from(s.rankTrack).orderBy(asc(s.rankTrack.sort), asc(s.rankTrack.id)),
    db.select({ id: s.rank.id, name: s.rank.name, trackId: s.rank.trackId, sort: s.rank.sort }).from(s.rank).orderBy(asc(s.rank.sort), asc(s.rank.id)),
    db.select({ id: s.career.id, name: s.career.name }).from(s.career).orderBy(asc(s.career.sort), asc(s.career.id)),
    db.select({ id: s.post.id, name: s.post.name }).from(s.post).orderBy(asc(s.post.name)),
    db.select({ id: s.orgUnit.id, name: s.orgUnit.name }).from(s.orgUnit).orderBy(asc(s.orgUnit.sort), asc(s.orgUnit.id)),
  ])
  const trackOrder = new Map(tracks.map((t, i) => [t.id, i]))
  const trackName = new Map(tracks.map(t => [t.id, t.name]))
  const rankOptions = [...ranks]
    .sort((a, b) => (trackOrder.get(a.trackId)! - trackOrder.get(b.trackId)!) || a.sort - b.sort || a.id - b.id)
    .map(r => ({ id: r.id, name: r.name, group: trackName.get(r.trackId) ?? '' }))

  /* Ränge nach Rangfolge (Laufbahn, dann Rang), alles andere alphabetisch */
  const rankPos = new Map(rankOptions.map((r, i) => [r.id, i]))
  const groupName = new Map((snap?.groups ?? []).map(g => [g.id, g.name]))
  /* Der Schnappschuss hält die Gruppen schon in TeamSpeak-Reihenfolge */
  const groupOrder = new Map((snap?.groups ?? []).map((g, i) => [g.id, i]))
  const label = (m: (typeof mappings)[number]): { source: MappingSource, name: string } => {
    if (m.isMemberRole) return { source: 'member', name: 'Alle Mitglieder' }
    if (m.rankId) {
      const r = rankOptions.find(x => x.id === m.rankId)
      return { source: 'rank', name: r ? `${r.name} (${r.group})` : `Rang #${m.rankId}` }
    }
    if (m.careerId) return { source: 'career', name: careers.find(x => x.id === m.careerId)?.name ?? `Laufbahn #${m.careerId}` }
    if (m.postId) return { source: 'post', name: posts.find(x => x.id === m.postId)?.name ?? `Dienstposten #${m.postId}` }
    return { source: 'orgUnit', name: units.find(x => x.id === m.orgUnitId)?.name ?? `OE #${m.orgUnitId}` }
  }

  const links = await db.select({
    memberId: s.externalIdentity.memberId, uid: s.externalIdentity.externalId, nickname: s.externalIdentity.displayName, since: s.externalIdentity.linkedAt,
    callsign: s.member.callsign, discharged: s.member.dischargedOn,
  }).from(s.externalIdentity).innerJoin(s.member, eq(s.member.id, s.externalIdentity.memberId))
    .where(and(eq(s.externalIdentity.provider, 'teamspeak'), isNotNull(s.externalIdentity.confirmedAt)))
    .orderBy(asc(s.member.callsign))
  const states = new Map((links.length ? await db.select().from(s.tsClient).where(inArray(s.tsClient.uid, links.map(l => l.uid))) : []).map(r => [r.uid, r]))
  const onlineMembers = new Set((snap?.clients ?? []).map(c => c.memberId).filter(Boolean))

  return {
    settings: publicTsSettings(stored, env),
    secretKeyMissing: !env.secretKey || env.secretKey.length < 32,
    job: job ? { lastRunAt: job.lastRunAt, lastOkAt: job.lastOkAt, lastError: job.lastError } : null,
    snapshotAt: snap?.at ?? null,
    serverOnline: snap?.clients.length ?? null,
    groups: (snap?.groups ?? []).map(g => ({ id: g.id, name: g.name })),
    channels: snap ? channelTree(snap.channels).map(c => ({ id: c.id, name: c.name, depth: c.depth })) : [],
    mappings: groupMappings(groupOrder, mappings.map(m => ({ id: m.id, groupId: m.externalId, groupName: groupName.get(m.externalId) ?? null, sourceId: m.rankId ?? m.careerId ?? m.postId ?? m.orgUnitId, order: m.rankId ? rankPos.get(m.rankId) : undefined, ...label(m) }))),
    sources: { rank: rankOptions, career: careers, post: posts, orgUnit: units },
    links: links.map((l) => {
      const st = states.get(l.uid)
      return {
        memberId: l.memberId, callsign: l.callsign, nickname: l.nickname, since: l.since, discharged: Boolean(l.discharged),
        online: onlineMembers.has(l.memberId),
        groups: (st?.applied ?? []).map(id => groupName.get(id) ?? `#${id}`),
        syncedAt: st?.appliedAt ?? null,
        error: st?.lastError ?? null,
      }
    }),
  }
}

/** Eine Zeile je Quelle mit allen ihren Servergruppen (Rang → mehrere Gruppen) */
export function groupMappings<T extends { id: number, groupId: string, groupName: string | null, source: MappingSource, sourceId: number | null, name: string, order?: number }>(groupOrder: Map<string, number>, rows: T[]) {
  const out = new Map<string, { key: string, source: MappingSource, sourceId: number | null, name: string, order?: number, groups: { mappingId: number, groupId: string, groupName: string | null }[] }>()
  for (const r of rows) {
    const key = `${r.source}:${r.sourceId ?? ''}`
    const row = out.get(key) ?? { key, source: r.source, sourceId: r.sourceId, name: r.name, order: r.order, groups: [] }
    row.groups.push({ mappingId: r.id, groupId: r.groupId, groupName: r.groupName })
    out.set(key, row)
  }
  const rank: Record<MappingSource, number> = { member: 0, rank: 1, career: 2, post: 3, orgUnit: 4 }
  return [...out.values()]
    /* Pills in TeamSpeak-Reihenfolge; unbekannte Gruppen ans Ende */
    .map(r => ({ ...r, groups: r.groups.sort((a, b) => (groupOrder.get(a.groupId) ?? Infinity) - (groupOrder.get(b.groupId) ?? Infinity) || Number(a.groupId) - Number(b.groupId)) }))
    .sort((a, b) => rank[a.source] - rank[b.source] || (a.order ?? Infinity) - (b.order ?? Infinity) || a.name.localeCompare(b.name, 'de'))
}

export interface MappingInput {
  source: MappingSource
  sourceId: number | null
  /** Eine oder mehrere Servergruppen für dieselbe Quelle */
  groupIds: string[]
}

/** Servergruppen einer Quelle zuordnen; schon vorhandene Paare werden übersprungen */
export async function addTsMapping(db: Db, actor: { id: number }, input: MappingInput) {
  const groupIds = [...new Set(input.groupIds.map(g => g.trim()))]
  if (!groupIds.length || groupIds.some(g => !/^\d{1,10}$/.test(g))) throw new ServiceError('Bitte mindestens eine Servergruppe wählen.')
  if (input.source !== 'member' && !input.sourceId) throw new ServiceError('Bitte die Quelle wählen.')
  const col = ({ rank: 'rankId', career: 'careerId', post: 'postId', orgUnit: 'orgUnitId', member: null } as const)[input.source]
  const existing = (await loadMappings(db, 'teamspeak'))
    .filter(m => (col ? m[col] === input.sourceId : m.isMemberRole))
    .map(m => m.externalId)
  const fresh = groupIds.filter(g => !existing.includes(g))
  if (!fresh.length) throw new ServiceError(groupIds.length === 1 ? 'Diese Zuordnung gibt es schon.' : 'Diese Zuordnungen gibt es schon.', 409)
  try {
    await db.transaction(async (tx) => {
      for (const groupId of fresh) {
        await tx.insert(s.roleMapping).values({ target: 'teamspeak', externalId: groupId, isMemberRole: input.source === 'member', ...(col ? { [col]: input.sourceId } : {}) })
      }
      await tx.insert(s.auditLog).values({ actorId: actor.id, action: 'teamspeak.mapping.add', entity: 'role_mapping', data: { source: input.source, sourceId: input.sourceId, groupIds: fresh } })
    })
  }
  catch (e) {
    if (e instanceof Error && /foreign key/i.test(e.message)) throw new ServiceError('Diese Quelle gibt es nicht (mehr).', 404)
    throw e
  }
  return { added: fresh.length, skipped: groupIds.length - fresh.length }
}

export async function deleteTsMapping(db: Db, actor: { id: number }, id: number) {
  const [m] = await db.select().from(s.roleMapping).where(and(eq(s.roleMapping.id, id), eq(s.roleMapping.target, 'teamspeak')))
  if (!m) throw new ServiceError('Diese Zuordnung gibt es nicht.', 404)
  await db.delete(s.roleMapping).where(eq(s.roleMapping.id, id))
  await db.insert(s.auditLog).values({ actorId: actor.id, action: 'teamspeak.mapping.delete', entity: 'role_mapping', entityId: String(id), data: { groupId: m.externalId } })
  return {}
}

const norm = (v: string) => v.normalize('NFKC').toLocaleLowerCase('de').replace(/[^\p{L}\p{N}]+/gu, '')

/**
 * „Ränge nach Namen zuordnen“: Servergruppen, die genauso heißen wie ein Rang (Groß-/Kleinschreibung, Leer- und
 * Sonderzeichen egal), werden diesem Rang zugeordnet. Ränge mit schon vorhandener Zuordnung bleiben, wie sie sind.
 */
export async function autoMapRanks(db: Db, actor: { id: number }) {
  const snap = await loadPresenceSnapshot(db)
  if (!snap?.groups.length) throw new ServiceError('Noch keine Servergruppen bekannt. Erst „Verbindung testen“ bzw. den ersten Abgleich abwarten.', 409)
  const ranks = await db.select({ id: s.rank.id, name: s.rank.name, abbr: s.rank.abbr }).from(s.rank)
  const mapped = new Set((await loadMappings(db, 'teamspeak')).map(m => m.rankId).filter(Boolean))
  const byName = new Map<string, string[]>()
  for (const g of snap.groups) byName.set(norm(g.name), [...(byName.get(norm(g.name)) ?? []), g.id])
  const added: { rank: string, group: string }[] = []
  const ambiguous: string[] = []
  for (const r of ranks) {
    if (mapped.has(r.id)) continue
    const hits = byName.get(norm(r.name)) ?? []
    if (hits.length > 1) {
      ambiguous.push(r.name)
      continue
    }
    if (hits.length === 1) {
      await db.insert(s.roleMapping).values({ target: 'teamspeak', externalId: hits[0]!, rankId: r.id })
      added.push({ rank: r.name, group: snap.groups.find(g => g.id === hits[0])!.name })
    }
  }
  if (added.length) await db.insert(s.auditLog).values({ actorId: actor.id, action: 'teamspeak.mapping.auto', entity: 'role_mapping', data: { added: added.length } })
  return { added, ambiguous }
}

/** „Verbindung testen“: anmelden, Server wählen, Clients/Gruppen/Channels zählen. Fehlertext für das Adminpanel. */
export async function testTsConnection(db: Db, env: TsEnvDefaults, connect: Connector = openSession) {
  const cfg = await loadTsConfig(db, env)
  const missing = missingConnection(cfg)
  if (missing) return { ok: false as const, error: missing }
  let session
  try {
    session = await connect(cfg)
  }
  catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : String(e) }
  }
  try {
    const serverName = await session.serverName()
    const clients = await session.clients()
    const groups = await session.groups()
    const channels = await session.channels()
    return { ok: true as const, serverName, clients: clients.length, groups: groups.length, channels: channels.length }
  }
  catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : String(e) }
  }
  finally {
    session.close()
  }
}
