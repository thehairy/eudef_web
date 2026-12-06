/*
 * Online-Status im Portal (grün/gelb/grau wie bei Discord). Regeln in @eudef/domain presence.ts.
 * Der Browser meldet sich per POST /api/presence; Mitgliederliste und Dashboard lesen den Stand.
 */
import { and, eq, gte, inArray, isNull, schema as s } from '@eudef/db'
import { PRESENCE_OFFLINE_MS, PRESENCE_ORDER, presenceState, type PresenceState } from '@eudef/domain'
import { loadRanks, type Db, rankView } from './people.ts'

/** Herzschlag: Fenster offen; `active` = in den letzten fünf Minuten Maus/Tastatur/Touch */
export async function recordPresence(db: Db, memberId: number, active: boolean, now = new Date()): Promise<void> {
  await db.insert(s.memberPresence)
    .values({ memberId, lastSeenAt: now, lastActiveAt: active ? now : null })
    .onDuplicateKeyUpdate({
      set: {
        lastSeenAt: now,
        ...(active ? { lastActiveAt: now } : {}),
      },
    })
}

export interface PresenceInfo {
  state: PresenceState
  /** Zuletzt im Portal (Herzschlag), für „zuletzt online“ */
  lastSeenAt: Date | null
  /** Letzte Eingabe, für „abwesend seit“ */
  lastActiveAt: Date | null
}

/** Status aller (oder der genannten) Mitglieder; wer nie im Portal war, fehlt in der Map (= offline) */
export async function presenceOf(db: Db, memberIds?: number[], now = new Date()): Promise<Map<number, PresenceInfo>> {
  if (memberIds && !memberIds.length) return new Map()
  const rows = await db.select().from(s.memberPresence)
    .where(memberIds ? inArray(s.memberPresence.memberId, memberIds) : undefined)
  return new Map(rows.map(r => [r.memberId, {
    state: presenceState({ lastSeenAt: r.lastSeenAt, lastActiveAt: r.lastActiveAt }, now),
    lastSeenAt: r.lastSeenAt,
    lastActiveAt: r.lastActiveAt,
  }]))
}

/** 01 Dashboard „Im Portal“: wer gerade online oder abwesend ist (ohne Entlassene) */
export async function portalOnline(db: Db, now = new Date()) {
  const since = new Date(now.getTime() - PRESENCE_OFFLINE_MS)
  const rows = await db.select({
    id: s.member.id,
    callsign: s.member.callsign,
    rankId: s.member.rankId,
    lastSeenAt: s.memberPresence.lastSeenAt,
    lastActiveAt: s.memberPresence.lastActiveAt,
  }).from(s.memberPresence)
    .innerJoin(s.member, eq(s.member.id, s.memberPresence.memberId))
    .where(and(gte(s.memberPresence.lastSeenAt, since), eq(s.member.kind, 'person'), isNull(s.member.dischargedOn)))
  const ranks = rows.length ? await loadRanks(db) : null
  return rows
    .map(r => ({
      id: r.id,
      callsign: r.callsign,
      rank: rankView(r.rankId ? ranks!.byId.get(r.rankId) : null),
      state: presenceState(r, now),
      lastActiveAt: r.lastActiveAt,
    }))
    .filter(r => r.state !== 'offline')
    .sort((a, b) => PRESENCE_ORDER[a.state] - PRESENCE_ORDER[b.state] || a.callsign.localeCompare(b.callsign, 'de'))
}
