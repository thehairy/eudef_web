/**
 * 06.4 Ränge & Beförderung (Recht „Ränge & Beförderungsordnung bearbeiten“, AD-14, AD-15): Ränge je Rangtabelle mit
 * Voraussetzungen, Faktor, festen Tagen, Ernennung, Funktion, Bemerkung, Zusatzanforderung und Abzeichen;
 * Reihenfolge der Ranggruppen; Ø Missionsdauer. Alle Änderungen stehen im audit_log (`ranks.*`).
 */
import { and, asc, count, eq, max, schema as s } from '@eudef/db'
import { activeCalcRules } from './calc-rules.ts'
import { type Actor, ServiceError } from './member-admin.ts'
import { type Db, insigniaOf } from './people.ts'
import { deleteUploads, storeUpload } from './uploads.ts'
import { loadPromotionAreaLabels, missionAverage } from './promotions.ts'
import { dropRoleMappingsOf } from './role-sync.ts'

export const INSIGNIA_TYPES = ['image/png', 'image/webp', 'image/jpeg', 'image/svg+xml', 'image/gif'] as const
export const INSIGNIA_MAX_BYTES = 1024 * 1024

const fmtH = (n: number) => (Math.round(n * 10) / 10).toString().replace('.', ',')

export async function rankAdminData(db: Db) {
  const calc = await activeCalcRules(db)
  const { rankDays } = calc.promotion
  const [ms, groups, tracks, ranks, holders, careers, labels] = await Promise.all([
    missionAverage(db, calc),
    db.select().from(s.rankGroup).orderBy(asc(s.rankGroup.sort), asc(s.rankGroup.id)),
    db.select().from(s.rankTrack).orderBy(asc(s.rankTrack.sort), asc(s.rankTrack.id)),
    db.select().from(s.rank).orderBy(asc(s.rank.sort), asc(s.rank.id)),
    db.select({ rankId: s.member.rankId, n: count() }).from(s.member).groupBy(s.member.rankId),
    db.select({ id: s.career.id, name: s.career.name }).from(s.career),
    loadPromotionAreaLabels(db),
  ])
  const avg = ms.avg
  const heldBy = (id: number) => holders.find(h => h.rankId === id)?.n ?? 0
  return {
    avg,
    /** Kürzel und Namen der Bereiche aus 06.2 */
    labels,
    avgText: `${fmtH(avg)} h`,
    msText: `${ms.mainEvents} Hauptevents${ms.countedOffDuties ? ` + ${ms.countedOffDuties} gewertete Offduties` : ''}`,
    groups: groups.map(g => ({ id: g.id, name: g.name, color: g.color })),
    tracks: tracks.map(t => ({
      id: t.id,
      name: t.name,
      career: careers.find(c => c.id === t.careerId)?.name ?? '—',
      ranks: ranks.filter(r => r.trackId === t.id).map((r) => {
        const row = { kiHours: Number(r.kiHours), minTimeFactor: r.minTimeFactor == null ? null : Number(r.minTimeFactor), fixedMinDays: r.fixedMinDays, fixedRegularDays: r.fixedRegularDays }
        const dd = rankDays(row, avg)
        const raw = avg > 0 ? row.kiHours / avg * 7 : null
        let calc = row.minTimeFactor == null
          ? 'Kein Faktor („/“): wird unabhängig von Mindest- und Regulärzeit vergeben.'
          : raw == null
            ? 'Kein Mittelwert vorhanden.'
            : `Formel: ${fmtH(row.kiHours)} h ÷ ${fmtH(avg)} h × 7 = ${Math.round(raw)} Tage regulär · × ${String(row.minTimeFactor).replace('.', ',')} = ${Math.round(raw * row.minTimeFactor)} Tage Mindestzeit`
        if (dd?.fixed) calc += ' · Feste Tage ersetzen die Formel.'
        const n = heldBy(r.id)
        return {
          id: r.id,
          name: r.name,
          abbr: r.abbr,
          groupId: r.groupId,
          kiHours: Number(r.kiHours),
          kiTotalHours: Number(r.kiTotalHours),
          leadHours: Number(r.leadHours),
          platoonLeadHours: Number(r.platoonLeadHours),
          missionSupportHours: Number(r.missionSupportHours),
          minTimeFactor: row.minTimeFactor,
          fixedMinDays: r.fixedMinDays,
          fixedRegularDays: r.fixedRegularDays,
          appointment: r.appointment,
          func: r.func,
          note: r.note,
          extraRequirement: r.extraRequirement,
          insignia: insigniaOf(r),
          uploaded: !!r.insignia?.startsWith('/api/ranks/'),
          holders: n,
          days: dd ? `${dd.min ?? '—'} / ${dd.reg ?? '—'} T` : 'ohne Zeitvorgabe',
          fixed: !!dd?.fixed,
          calc,
        }
      }),
    })),
  }
}

export type RankAction
  = | { type: 'rank.create', trackId: number, name: string }
    | { type: 'rank.update', id: number, name: string, abbr: string, groupId: number, kiHours: number, kiTotalHours: number, leadHours: number, platoonLeadHours: number, missionSupportHours: number, minTimeFactor: number | null, fixedMinDays: number | null, fixedRegularDays: number | null, appointment: boolean, func: string, note: string, extraRequirement: string }
    | { type: 'rank.move', id: number, dir: -1 | 1 }
    | { type: 'rank.delete', id: number }
    | { type: 'group.move', id: number, dir: -1 | 1 }

export async function applyRankAction(db: Db, actor: Actor, a: RankAction): Promise<{ id?: number }> {
  const result = await runRank(db, a)
  await db.insert(s.auditLog).values({ actorId: actor.id, action: `ranks.${a.type}`, entity: 'rank', entityId: 'id' in a ? String(a.id) : result.id ? String(result.id) : null, data: a as unknown as Record<string, unknown> })
  return result
}

async function swap<T extends { id: number }>(list: T[], id: number, dir: -1 | 1, write: (id: number, sort: number) => Promise<unknown>) {
  const i = list.findIndex(x => x.id === id)
  if (i < 0) throw new ServiceError('Nicht gefunden.', 404)
  const j = i + dir
  if (j < 0 || j >= list.length) return
  const next = [...list]
  ;[next[i], next[j]] = [next[j]!, next[i]!]
  for (const [sort, x] of next.entries()) await write(x.id, sort)
}

async function runRank(db: Db, a: RankAction): Promise<{ id?: number }> {
  switch (a.type) {
    case 'rank.create': {
      const name = a.name.trim()
      if (!name) throw new ServiceError('Bitte einen Rangnamen eingeben.')
      const [dup] = await db.select({ id: s.rank.id }).from(s.rank).where(and(eq(s.rank.trackId, a.trackId), eq(s.rank.name, name)))
      if (dup) throw new ServiceError('Diesen Rang gibt es in dieser Laufbahn schon.')
      const [last] = await db.select({ m: max(s.rank.sort) }).from(s.rank).where(eq(s.rank.trackId, a.trackId))
      const [lastRow] = await db.select({ groupId: s.rank.groupId }).from(s.rank).where(eq(s.rank.trackId, a.trackId)).orderBy(asc(s.rank.sort)).limit(1)
      const groupId = lastRow?.groupId ?? (await db.select({ id: s.rankGroup.id }).from(s.rankGroup).orderBy(asc(s.rankGroup.sort)).limit(1))[0]?.id
      if (!groupId) throw new ServiceError('Es gibt keine Ranggruppe.')
      const [res] = await db.insert(s.rank).values({ trackId: a.trackId, groupId, name, sort: (last?.m ?? -1) + 1 })
      return { id: res.insertId }
    }
    case 'rank.update': {
      const name = a.name.trim()
      if (!name) throw new ServiceError('Der Rangname darf nicht leer sein.')
      const [r] = await db.select().from(s.rank).where(eq(s.rank.id, a.id))
      if (!r) throw new ServiceError('Diesen Rang gibt es nicht.', 404)
      const [dup] = await db.select({ id: s.rank.id }).from(s.rank).where(and(eq(s.rank.trackId, r.trackId), eq(s.rank.name, name)))
      if (dup && dup.id !== a.id) throw new ServiceError('Diesen Rang gibt es in dieser Laufbahn schon.')
      if (a.minTimeFactor != null && !(a.minTimeFactor > 0 && a.minTimeFactor <= 1)) throw new ServiceError('Der Faktor liegt zwischen 0 und 1 (leer = „/“).')
      await db.update(s.rank).set({
        name,
        // Standardabzeichen hängen am Rangnamen (insigniaOf): beim Umbenennen den Pfad festschreiben, sonst geht das Bild verloren
        ...(!r.insignia && name !== r.name ? { insignia: insigniaOf(r) } : {}),
        abbr: a.abbr.trim(),
        groupId: a.groupId,
        kiHours: a.kiHours,
        kiTotalHours: a.kiTotalHours,
        leadHours: a.leadHours,
        platoonLeadHours: a.platoonLeadHours,
        missionSupportHours: a.missionSupportHours,
        minTimeFactor: a.minTimeFactor,
        fixedMinDays: a.fixedMinDays,
        fixedRegularDays: a.fixedRegularDays,
        appointment: a.appointment,
        func: a.func.trim(),
        note: a.note.trim(),
        extraRequirement: a.extraRequirement.trim(),
      }).where(eq(s.rank.id, a.id))
      return {}
    }
    case 'rank.move': {
      const [r] = await db.select({ trackId: s.rank.trackId }).from(s.rank).where(eq(s.rank.id, a.id))
      if (!r) throw new ServiceError('Diesen Rang gibt es nicht.', 404)
      const list = await db.select({ id: s.rank.id }).from(s.rank).where(eq(s.rank.trackId, r.trackId)).orderBy(asc(s.rank.sort), asc(s.rank.id))
      await swap(list, a.id, a.dir, (id, sort) => db.update(s.rank).set({ sort }).where(eq(s.rank.id, id)))
      return {}
    }
    case 'rank.delete': {
      const [h] = await db.select({ n: count() }).from(s.member).where(eq(s.member.rankId, a.id))
      if ((h?.n ?? 0) > 0) throw new ServiceError(`Löschen erst möglich, wenn niemand diesen Rang trägt (${h!.n}).`)
      try {
        await db.transaction(async (tx) => {
          await dropRoleMappingsOf(tx, { rankIds: [a.id] })
          await tx.delete(s.rank).where(eq(s.rank.id, a.id))
        })
      }
      catch {
        throw new ServiceError('Der Rang wird noch verwendet (Beförderungen, Dienstposten oder Regeln).')
      }
      return {}
    }
    case 'group.move': {
      const list = await db.select({ id: s.rankGroup.id }).from(s.rankGroup).orderBy(asc(s.rankGroup.sort), asc(s.rankGroup.id))
      await swap(list, a.id, a.dir, (id, sort) => db.update(s.rankGroup).set({ sort }).where(eq(s.rankGroup.id, id)))
      return {}
    }
  }
}

/** Abzeichen hochladen (Base64, max. 1 MB); rank.insignia zeigt danach auf /api/ranks/<id>/insignia */
export async function setInsignia(db: Db, actor: Actor, rankId: number, mime: string, base64: string) {
  if (!(INSIGNIA_TYPES as readonly string[]).includes(mime)) throw new ServiceError('Bitte ein Bild wählen (PNG, WebP, JPG oder SVG).')
  const bytes = Math.floor(base64.length * 3 / 4)
  if (bytes > INSIGNIA_MAX_BYTES) throw new ServiceError('Das Bild ist größer als 1 MB.')
  const [r] = await db.select({ id: s.rank.id, old: s.rank.insigniaUploadId }).from(s.rank).where(eq(s.rank.id, rankId))
  if (!r) throw new ServiceError('Diesen Rang gibt es nicht.', 404)
  const uploadId = await storeUpload(db, { kind: 'rank_insignia', mime, data: Buffer.from(base64, 'base64'), uploadedById: actor.id })
  await db.update(s.rank).set({ insignia: `/api/ranks/${rankId}/insignia?v=${Date.now().toString(36)}`, insigniaUploadId: uploadId }).where(eq(s.rank.id, rankId))
  await deleteUploads(db, [r.old])
  await db.insert(s.auditLog).values({ actorId: actor.id, action: 'ranks.insignia', entity: 'rank', entityId: String(rankId), data: { mime, bytes } })
}

export async function removeInsignia(db: Db, actor: Actor, rankId: number) {
  const [r] = await db.select({ old: s.rank.insigniaUploadId }).from(s.rank).where(eq(s.rank.id, rankId))
  await db.update(s.rank).set({ insignia: null, insigniaUploadId: null }).where(eq(s.rank.id, rankId))
  await deleteUploads(db, [r?.old])
  await db.insert(s.auditLog).values({ actorId: actor.id, action: 'ranks.insignia.remove', entity: 'rank', entityId: String(rankId), data: {} })
}
