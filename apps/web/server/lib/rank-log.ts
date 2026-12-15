/**
 * Rangverlauf (WUN-70): jede Rangänderung im Portal wird mit Zeitpunkt festgehalten, damit sich der Rang an einem Einsatz
 * bestimmen lässt (Credits: dauerhafter Rang-Zuschlag). Änderungen aus dem Import tauchen nicht auf; ohne Eintrag gilt
 * der aktuelle Rang.
 */
import { asc, inArray, schema as s } from '@eudef/db'
import type { Db } from './people.ts'

export async function logRankChange(db: Db, memberId: number, fromRankId: number | null, toRankId: number | null, at = new Date()) {
  if (fromRankId === toRankId) return
  await db.insert(s.memberRankLog).values({ memberId, fromRankId, toRankId, at })
}

/**
 * Rang je Person zu einem Zeitpunkt: letzter Eintrag bis dahin; liegt der Zeitpunkt vor dem ersten Eintrag, der Rang
 * davor (`fromRankId`); ganz ohne Eintrag der aktuelle Rang.
 */
export async function rankHistory(db: Db, memberIds: readonly number[]) {
  const ids = memberIds.length ? [...memberIds] : [0]
  const [current, log] = await Promise.all([
    db.select({ id: s.member.id, rankId: s.member.rankId }).from(s.member).where(inArray(s.member.id, ids)),
    db.select({ memberId: s.memberRankLog.memberId, fromRankId: s.memberRankLog.fromRankId, toRankId: s.memberRankLog.toRankId, at: s.memberRankLog.at })
      .from(s.memberRankLog).where(inArray(s.memberRankLog.memberId, ids)).orderBy(asc(s.memberRankLog.at), asc(s.memberRankLog.id)),
  ])
  const now = new Map(current.map(m => [m.id, m.rankId]))
  const byMember = new Map<number, typeof log>()
  for (const r of log) byMember.set(r.memberId, [...byMember.get(r.memberId) ?? [], r])
  return (memberId: number, at: Date): number | null => {
    const list = byMember.get(memberId)
    if (!list?.length) return now.get(memberId) ?? null
    let last: (typeof log)[number] | null = null
    for (const r of list) {
      if (r.at.getTime() > at.getTime()) break
      last = r
    }
    return last ? last.toRankId : list[0]!.fromRankId
  }
}
