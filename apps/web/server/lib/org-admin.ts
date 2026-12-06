/**
 * 06.6 Organisation (Recht „Organisation bearbeiten“, AD-17 bis AD-22): Organigramm, OEs, Dienstposten,
 * Aufnahme-Checkliste. Alle Änderungen wirken sofort und stehen im audit_log (`org.*`).
 */
import { and, asc, eq, inArray, isNull, max, schema as s } from '@eudef/db'
import {
  compareByRank, OE_LEAD_DEFAULT_PERMISSIONS, oeLeadPostName, oeShortName, orgUnitDeleteBlocker, postDeleteBlocker,
} from '@eudef/domain'
import { type Actor, ServiceError, setTakeoverRank, takeoverRank } from './member-admin.ts'
import { careerReadyMap } from './promotions.ts'
import { type Db, loadOrgUnits, loadPeople, loadPosts, loadRanks, requirementIssues, today } from './people.ts'
import { dropGrantsOf, ensurePermissionCatalog } from './rights.ts'
import { dropRoleMappingsOf } from './role-sync.ts'

export async function orgAdminData(db: Db) {
  const ranks = await loadRanks(db)
  const [departments, sections, slots, units, posts, people, careers, steps] = await Promise.all([
    db.select().from(s.orgDepartment).orderBy(asc(s.orgDepartment.sort), asc(s.orgDepartment.id)),
    db.select().from(s.orgSection).orderBy(asc(s.orgSection.sort), asc(s.orgSection.id)),
    db.select().from(s.orgPostSlot),
    loadOrgUnits(db),
    loadPosts(db),
    loadPeople(db, { ranks }),
    db.select({ id: s.career.id, name: s.career.name, exemptFromDrills: s.career.exemptFromDrills }).from(s.career).orderBy(asc(s.career.sort)),
    db.select({ id: s.onboardingStep.id, text: s.onboardingStep.text }).from(s.onboardingStep).orderBy(asc(s.onboardingStep.sort), asc(s.onboardingStep.id)),
  ])
  const current = people.filter(p => !p.dischargedOn).sort(compareByRank)
  /* Wechselregeln und Wechselbereite (06.6, AD-21, ZR-06) */
  const [rules, ready, areas, tracks, takeover] = await Promise.all([
    db.select().from(s.careerRule),
    careerReadyMap(db, current.map(p => p.id)),
    db.select({ id: s.area.id, name: s.area.name }).from(s.area).orderBy(asc(s.area.sort), asc(s.area.id)),
    db.select({ careerId: s.rankTrack.careerId }).from(s.rankTrack),
    takeoverRank(db).catch(() => null),
  ])
  const unassigned = units.find(u => u.kind === 'unassigned')
  const oeLeadPosts = new Set(units.map(u => u.leadPostId).filter(Boolean))
  return {
    departments: departments.map(d => ({
      id: d.id, kind: d.kind, code: d.code, staffCode: d.staffCode, name: d.name, echelon: d.echelon,
      leadPostIds: slots.filter(sl => sl.departmentId === d.id && !sl.sectionId).map(sl => sl.postId),
      sections: sections.filter(x => x.departmentId === d.id).map(x => ({ id: x.id, name: x.name })),
    })),
    orgUnits: units.map(u => ({
      id: u.id, kind: u.kind, name: u.name, color: u.color, leadPostId: u.leadPostId,
      memberCount: current.filter(p => (p.orgUnitId ?? unassigned?.id) === u.id).length,
      leadIds: u.leadPostId ? current.filter(p => p.postIds.includes(u.leadPostId!)).map(p => p.id) : [],
    })),
    posts: posts.map((p) => {
      const slot = slots.find(sl => sl.postId === p.id)
      return {
        id: p.id, name: p.name, minRankId: p.minRankId, careerIds: p.careerIds,
        departmentId: slot?.departmentId ?? null, sectionId: slot?.sectionId ?? null, title: slot?.title ?? '', target: slot?.target ?? 0,
        holderIds: current.filter(h => h.postIds.includes(p.id)).map(h => h.id),
        isOeLead: oeLeadPosts.has(p.id),
      }
    }),
    ranks: ranks.list.map(r => ({ id: r.id, name: r.name, group: r.group, track: r.trackName })),
    careers: careers.map((c) => {
      const r = rules.find(x => x.careerId === c.id)
      const fixed = c.name === 'Anwärter' || c.name === 'Reservist'
      const members = current.filter(p => p.career === c.name).length
      return {
        id: c.id,
        name: c.name,
        fixed,
        members,
        canDelete: !fixed && !members && !tracks.some(t => t.careerId === c.id) && !people.some(p => p.career === c.name),
        rule: {
          minRankId: r?.minRankId ?? null,
          operationHours: r?.operationHours == null ? null : Number(r.operationHours),
          operationAreaId: r?.operationAreaId ?? null,
          trainingHours: r?.trainingHours == null ? null : Number(r.trainingHours),
          trainingAreaId: r?.trainingAreaId ?? null,
          serviceDays: r?.serviceDays ?? null,
        },
        ready: current.filter(p => ready.get(p.id)?.some(x => x.id === c.id)).map(p => ({ id: p.id, callsign: p.callsign })),
      }
    }),
    areas,
    people: current.map(p => ({ id: p.id, callsign: p.callsign, career: p.career, rankId: p.rankId })),
    steps,
    /* Rang nach der Übernahme in die Mannschaft (AD-22); configured=false: Standard „Jäger“ */
    takeoverRank: takeover,
  }
}

export type OrgAdminData = Awaited<ReturnType<typeof orgAdminData>>

export type OrgAction
  = | { type: 'department.create', name: string, code: string, staffCode: string }
    | { type: 'department.update', id: number, name: string, code: string, staffCode: string, echelon: string | null }
    | { type: 'department.lead', id: number, postIds: number[] }
    | { type: 'department.move', id: number, dir: -1 | 1 }
    | { type: 'department.delete', id: number }
    | { type: 'section.create', departmentId: number, name: string }
    | { type: 'section.update', id: number, name: string }
    | { type: 'section.move', id: number, dir: -1 | 1 }
    | { type: 'section.delete', id: number }
    | { type: 'unit.create', name: string, color: string | null, reserve?: boolean }
    | { type: 'unit.update', id: number, name: string, color: string | null }
    | { type: 'unit.lead', id: number, memberIds: number[], confirm?: boolean }
    | { type: 'unit.move', id: number, dir: -1 | 1 }
    | { type: 'unit.delete', id: number }
    | { type: 'post.create', name: string }
    | { type: 'post.update', id: number, name: string, departmentId: number | null, sectionId: number | null, title: string, target: number, minRankId: number | null, careerIds: number[] }
    | { type: 'post.holders', id: number, memberIds: number[], confirm?: boolean }
    | { type: 'post.move', id: number, dir: -1 | 1 }
    | { type: 'post.delete', id: number }
    | { type: 'career.create', name: string }
    | { type: 'career.update', id: number, name: string }
    | { type: 'career.move', id: number, dir: -1 | 1 }
    | { type: 'career.delete', id: number }
    | { type: 'career.rule', id: number, minRankId: number | null, operationHours: number | null, operationAreaId: number | null, trainingHours: number | null, trainingAreaId: number | null, serviceDays: number | null }
    | { type: 'step.create', text: string }
    | { type: 'step.update', id: number, text: string }
    | { type: 'step.move', id: number, dir: -1 | 1 }
    | { type: 'step.delete', id: number }
    | { type: 'takeover.rank', rankId: number | null }

const nonEmpty = (v: string, what: string) => {
  const t = v.trim()
  if (!t) throw new ServiceError(`${what} darf nicht leer sein.`)
  return t
}

/** Reihenfolge tauschen: Liste nach sort holen, Element um eins verschieben, alle neu nummerieren */
async function move<T extends { id: number }>(list: T[], id: number, dir: -1 | 1, write: (id: number, sort: number) => Promise<unknown>) {
  const i = list.findIndex(x => x.id === id)
  if (i < 0) throw new ServiceError('Nicht gefunden.', 404)
  const j = i + dir
  if (j < 0 || j >= list.length) return
  const next = [...list]
  ;[next[i], next[j]] = [next[j]!, next[i]!]
  for (const [sort, x] of next.entries()) await write(x.id, sort)
}

async function nextSort(db: Db, table: typeof s.orgDepartment | typeof s.orgSection | typeof s.orgUnit | typeof s.post | typeof s.onboardingStep | typeof s.career) {
  const [row] = await db.select({ m: max(table.sort) }).from(table)
  return (row?.m ?? -1) + 1
}

/**
 * Inhaber eines Dienstpostens setzen (AD-20). Fehlende Voraussetzungen brauchen `confirm`.
 * Schreibt je Person einen Akteneintrag DIENSTPOSTEN.
 */
async function setHolders(db: Db, actor: Actor, postId: number, memberIds: number[], confirm: boolean | undefined) {
  const ranks = await loadRanks(db)
  const [posts, people] = await Promise.all([loadPosts(db), loadPeople(db, { ranks })])
  const post = posts.find(p => p.id === postId)
  if (!post) throw new ServiceError('Diesen Dienstposten gibt es nicht.', 404)
  const wanted = [...new Set(memberIds)]
  const current = people.filter(p => p.postIds.includes(postId)).map(p => p.id)
  const added = people.filter(p => wanted.includes(p.id) && !current.includes(p.id))
  if (added.length !== wanted.filter(id => !current.includes(id)).length) throw new ServiceError('Unbekannte Person.')
  if (added.some(p => p.dischargedOn)) throw new ServiceError('Entlassene können keinen Dienstposten bekommen.')
  const removed = people.filter(p => current.includes(p.id) && !wanted.includes(p.id))
  const issues = added.flatMap(p => requirementIssues(post, p, ranks).map(i => `${p.callsign}: ${i} fehlt`))
  if (issues.length && !confirm) throw new ServiceError('Voraussetzungen nicht erfüllt. Trotzdem vergeben?', 409, issues)
  const day = today()
  await db.transaction(async (tx) => {
    if (removed.length) await tx.delete(s.memberPost).where(and(eq(s.memberPost.postId, postId), inArray(s.memberPost.memberId, removed.map(p => p.id))))
    if (added.length) await tx.insert(s.memberPost).values(added.map(p => ({ memberId: p.id, postId, since: day })))
    const entries = [
      ...removed.map(p => ({ memberId: p.id, text: `Dienstposten abgegeben: ${post.name}.` })),
      ...added.map((p) => {
        const miss = requirementIssues(post, p, ranks)
        return { memberId: p.id, text: `Dienstposten übernommen: ${post.name}${miss.length ? ` (trotz fehlender Voraussetzung: ${miss.join(', ')})` : ''}.` }
      }),
    ]
    if (entries.length) {
      await tx.insert(s.recordEntry).values(entries.map(e => ({ ...e, date: day, kind: 'DIENSTPOSTEN' as const, byId: actor.id, byName: actor.callsign })))
    }
  })
  return { added: added.map(p => p.id), removed: removed.map(p => p.id), confirmed: issues }
}

export async function applyOrgAction(db: Db, actor: Actor, a: OrgAction): Promise<{ id?: number }> {
  const result = await run(db, actor, a)
  await db.insert(s.auditLog).values({ actorId: actor.id, action: `org.${a.type}`, entity: 'org', entityId: 'id' in a ? String(a.id) : result.id ? String(result.id) : null, data: a as unknown as Record<string, unknown> })
  return result
}

async function run(db: Db, actor: Actor, a: OrgAction): Promise<{ id?: number }> {
  switch (a.type) {
    /* ---------------------------------------------------------- Organigramm (AD-17) */
    case 'department.create': {
      const [res] = await db.insert(s.orgDepartment).values({ kind: 'staff', name: nonEmpty(a.name, 'Der Name'), code: a.code.trim(), staffCode: a.staffCode.trim(), sort: await nextSort(db, s.orgDepartment) })
      return { id: res.insertId }
    }
    case 'department.update': {
      await db.update(s.orgDepartment).set({ name: nonEmpty(a.name, 'Der Name'), code: a.code.trim(), staffCode: a.staffCode.trim(), echelon: a.echelon?.trim() || null }).where(eq(s.orgDepartment.id, a.id))
      return {}
    }
    case 'department.lead': {
      const [d] = await db.select({ kind: s.orgDepartment.kind }).from(s.orgDepartment).where(eq(s.orgDepartment.id, a.id)).limit(1)
      if (!d) throw new ServiceError('Diese Abteilung gibt es nicht.', 404)
      await db.transaction(async (tx) => {
        // Bisherige Leitung ohne Einheit zurücklassen, neue Leitung an die Abteilung hängen
        await tx.update(s.orgPostSlot).set({ departmentId: null }).where(and(eq(s.orgPostSlot.departmentId, a.id), isNull(s.orgPostSlot.sectionId)))
        for (const postId of a.postIds) {
          const [existing] = await tx.select({ id: s.orgPostSlot.id }).from(s.orgPostSlot).where(eq(s.orgPostSlot.postId, postId)).limit(1)
          if (existing) await tx.update(s.orgPostSlot).set({ departmentId: a.id, sectionId: null }).where(eq(s.orgPostSlot.id, existing.id))
          else await tx.insert(s.orgPostSlot).values({ postId, departmentId: a.id, target: 1 })
        }
      })
      return {}
    }
    case 'department.move': {
      const list = await db.select({ id: s.orgDepartment.id }).from(s.orgDepartment).orderBy(asc(s.orgDepartment.sort), asc(s.orgDepartment.id))
      await move(list, a.id, a.dir, (id, sort) => db.update(s.orgDepartment).set({ sort }).where(eq(s.orgDepartment.id, id)))
      return {}
    }
    case 'department.delete': {
      const [d] = await db.select({ kind: s.orgDepartment.kind }).from(s.orgDepartment).where(eq(s.orgDepartment.id, a.id)).limit(1)
      if (!d) throw new ServiceError('Diese Abteilung gibt es nicht.', 404)
      if (d.kind !== 'staff') throw new ServiceError('Führung und „Züge / OEs“ bleiben immer bestehen.', 409)
      await db.transaction(async (tx) => {
        await tx.update(s.orgPostSlot).set({ departmentId: null, sectionId: null }).where(eq(s.orgPostSlot.departmentId, a.id))
        await tx.delete(s.orgDepartment).where(eq(s.orgDepartment.id, a.id))
      })
      return {}
    }
    case 'section.create': {
      const [d] = await db.select({ kind: s.orgDepartment.kind }).from(s.orgDepartment).where(eq(s.orgDepartment.id, a.departmentId)).limit(1)
      if (!d) throw new ServiceError('Diese Abteilung gibt es nicht.', 404)
      if (d.kind === 'oe') throw new ServiceError('Die Einheiten von „Züge / OEs“ sind die OEs selbst (Reiter „OEs“).', 409)
      const [row] = await db.select({ m: max(s.orgSection.sort) }).from(s.orgSection).where(eq(s.orgSection.departmentId, a.departmentId))
      const [res] = await db.insert(s.orgSection).values({ departmentId: a.departmentId, name: a.name.trim(), sort: (row?.m ?? -1) + 1 })
      return { id: res.insertId }
    }
    case 'section.update':
      await db.update(s.orgSection).set({ name: a.name.trim() }).where(eq(s.orgSection.id, a.id))
      return {}
    case 'section.move': {
      const [sec] = await db.select({ departmentId: s.orgSection.departmentId }).from(s.orgSection).where(eq(s.orgSection.id, a.id)).limit(1)
      if (!sec) throw new ServiceError('Diese Einheit gibt es nicht.', 404)
      const list = await db.select({ id: s.orgSection.id }).from(s.orgSection).where(eq(s.orgSection.departmentId, sec.departmentId)).orderBy(asc(s.orgSection.sort), asc(s.orgSection.id))
      await move(list, a.id, a.dir, (id, sort) => db.update(s.orgSection).set({ sort }).where(eq(s.orgSection.id, id)))
      return {}
    }
    case 'section.delete':
      // Entfernte Einheiten lassen ihre Dienstposten ohne Einheit zurück (nicht als Leitung der Abteilung)
      await db.transaction(async (tx) => {
        await tx.update(s.orgPostSlot).set({ departmentId: null, sectionId: null }).where(eq(s.orgPostSlot.sectionId, a.id))
        await tx.delete(s.orgSection).where(eq(s.orgSection.id, a.id))
      })
      return {}

    /* ---------------------------------------------------------- OEs (AD-18, AD-19) */
    case 'unit.create': {
      const name = nonEmpty(a.name, 'Der Name')
      const postName = oeLeadPostName(name)
      const [dupe] = await db.select({ id: s.post.id }).from(s.post).where(eq(s.post.name, postName)).limit(1)
      if (dupe) throw new ServiceError(`Den Dienstposten „${postName}“ gibt es schon.`, 409)
      await ensurePermissionCatalog(db)
      const perms = await db.select({ id: s.permission.id, name: s.permission.name }).from(s.permission).where(inArray(s.permission.key, [...OE_LEAD_DEFAULT_PERMISSIONS]))
      const unitSort = await nextSort(db, s.orgUnit)
      const postSort = await nextSort(db, s.post)
      return db.transaction(async (tx) => {
        const [p] = await tx.insert(s.post).values({ name: postName, sort: postSort })
        const [u] = await tx.insert(s.orgUnit).values({ kind: a.reserve ? 'reserve' : 'oe', name, color: a.color, leadPostId: p.insertId, sort: unitSort })
        if (perms.length) await tx.insert(s.permissionGrant).values(perms.map(x => ({ permissionId: x.id, postId: p.insertId })))
        await tx.insert(s.grantLog).values({ actorId: actor.id, text: `Dienstposten ${postName}: Standardrechte der OE-Leitung vergeben (${perms.map(x => x.name).join(', ')})`, data: { post: p.insertId } })
        // „Ohne Zuordnung“ bleibt am Ende
        await tx.update(s.orgUnit).set({ sort: unitSort + 1 }).where(eq(s.orgUnit.kind, 'unassigned'))
        return { id: u.insertId }
      })
    }
    case 'unit.update': {
      const [u] = await db.select().from(s.orgUnit).where(eq(s.orgUnit.id, a.id)).limit(1)
      if (!u) throw new ServiceError('Diese OE gibt es nicht.', 404)
      const name = nonEmpty(a.name, 'Der Name')
      if (u.kind === 'unassigned' && name !== u.name) throw new ServiceError('„Ohne Zuordnung“ lässt sich nicht umbenennen.', 409)
      await db.transaction(async (tx) => {
        await tx.update(s.orgUnit).set({ name, color: a.color }).where(eq(s.orgUnit.id, a.id))
        // Umbenennen benennt den Leiter-Posten mit (AD-18)
        if (u.leadPostId && name !== u.name) await tx.update(s.post).set({ name: oeLeadPostName(name) }).where(eq(s.post.id, u.leadPostId))
      })
      return {}
    }
    case 'unit.lead': {
      const [u] = await db.select().from(s.orgUnit).where(eq(s.orgUnit.id, a.id)).limit(1)
      if (!u) throw new ServiceError('Diese OE gibt es nicht.', 404)
      if (!u.leadPostId) throw new ServiceError(`„${oeShortName(u.name)}“ hat keine Leitung.`, 409)
      await setHolders(db, actor, u.leadPostId, a.memberIds, a.confirm)
      return {}
    }
    case 'unit.move': {
      const list = await db.select({ id: s.orgUnit.id }).from(s.orgUnit).orderBy(asc(s.orgUnit.sort), asc(s.orgUnit.id))
      await move(list, a.id, a.dir, (id, sort) => db.update(s.orgUnit).set({ sort }).where(eq(s.orgUnit.id, id)))
      return {}
    }
    case 'unit.delete': {
      const [u] = await db.select().from(s.orgUnit).where(eq(s.orgUnit.id, a.id)).limit(1)
      if (!u) throw new ServiceError('Diese OE gibt es nicht.', 404)
      const members = await db.select({ id: s.member.id }).from(s.member).where(and(eq(s.member.orgUnitId, a.id), isNull(s.member.dischargedOn)))
      const blocker = orgUnitDeleteBlocker({ kind: u.kind, memberCount: members.length })
      if (blocker) throw new ServiceError(blocker, 409)
      await db.transaction(async (tx) => {
        await dropRoleMappingsOf(tx, { orgUnitIds: [a.id], postIds: u.leadPostId ? [u.leadPostId] : [] })
        await tx.delete(s.orgUnit).where(eq(s.orgUnit.id, a.id))
        if (u.leadPostId) {
          await dropGrantsOf(tx, { postIds: [u.leadPostId] })
          await tx.delete(s.post).where(eq(s.post.id, u.leadPostId))
          await tx.insert(s.grantLog).values({ actorId: actor.id, text: `OE „${u.name}“ gelöscht, Dienstposten ${oeLeadPostName(u.name)} samt Rechten entfernt`, data: { unit: a.id } })
        }
      })
      return {}
    }

    /* ---------------------------------------------------------- Dienstposten (AD-20) */
    case 'post.create': {
      const name = nonEmpty(a.name, 'Der Name')
      const [dupe] = await db.select({ id: s.post.id }).from(s.post).where(eq(s.post.name, name)).limit(1)
      if (dupe) throw new ServiceError(`Den Dienstposten „${name}“ gibt es schon.`, 409)
      const [res] = await db.insert(s.post).values({ name, sort: await nextSort(db, s.post) })
      return { id: res.insertId }
    }
    case 'post.update': {
      const [p] = await db.select({ id: s.post.id, name: s.post.name }).from(s.post).where(eq(s.post.id, a.id)).limit(1)
      if (!p) throw new ServiceError('Diesen Dienstposten gibt es nicht.', 404)
      const name = nonEmpty(a.name, 'Der Name')
      if (name !== p.name) {
        const [dupe] = await db.select({ id: s.post.id }).from(s.post).where(eq(s.post.name, name)).limit(1)
        if (dupe) throw new ServiceError(`Den Dienstposten „${name}“ gibt es schon.`, 409)
      }
      let departmentId = a.departmentId
      if (a.sectionId) {
        const [sec] = await db.select({ departmentId: s.orgSection.departmentId }).from(s.orgSection).where(eq(s.orgSection.id, a.sectionId)).limit(1)
        if (!sec) throw new ServiceError('Diese Einheit gibt es nicht.')
        departmentId = sec.departmentId
      }
      await db.transaction(async (tx) => {
        await tx.update(s.post).set({ name, minRankId: a.minRankId }).where(eq(s.post.id, a.id))
        await tx.delete(s.postCareer).where(eq(s.postCareer.postId, a.id))
        if (a.careerIds.length) await tx.insert(s.postCareer).values([...new Set(a.careerIds)].map(careerId => ({ postId: a.id, careerId })))
        const [slot] = await tx.select({ id: s.orgPostSlot.id }).from(s.orgPostSlot).where(eq(s.orgPostSlot.postId, a.id)).limit(1)
        const values = { departmentId, sectionId: a.sectionId, title: a.title.trim(), target: Math.max(0, Math.min(99, Math.round(a.target))) }
        if (!departmentId && !a.sectionId) {
          if (slot) await tx.delete(s.orgPostSlot).where(eq(s.orgPostSlot.id, slot.id))
        }
        else if (slot) await tx.update(s.orgPostSlot).set(values).where(eq(s.orgPostSlot.id, slot.id))
        else await tx.insert(s.orgPostSlot).values({ postId: a.id, ...values })
      })
      return {}
    }
    case 'post.holders':
      await setHolders(db, actor, a.id, a.memberIds, a.confirm)
      return {}
    case 'post.move': {
      const list = await db.select({ id: s.post.id }).from(s.post).orderBy(asc(s.post.sort), asc(s.post.id))
      await move(list, a.id, a.dir, (id, sort) => db.update(s.post).set({ sort }).where(eq(s.post.id, id)))
      return {}
    }
    case 'post.delete': {
      const [holders, lead] = await Promise.all([
        db.select({ id: s.memberPost.memberId }).from(s.memberPost).where(eq(s.memberPost.postId, a.id)),
        db.select({ id: s.orgUnit.id }).from(s.orgUnit).where(eq(s.orgUnit.leadPostId, a.id)).limit(1),
      ])
      const blocker = postDeleteBlocker({ holderCount: holders.length, isOeLead: lead.length > 0 })
      if (blocker) throw new ServiceError(blocker, 409)
      await db.transaction(async (tx) => {
        await dropGrantsOf(tx, { postIds: [a.id] })
        await dropRoleMappingsOf(tx, { postIds: [a.id] })
        await tx.delete(s.post).where(eq(s.post.id, a.id))
      })
      return {}
    }

    /* ---------------------------------------------------------- Laufbahnen und Wechselregeln (AD-21, ZR-06) */
    case 'career.create': {
      const [res] = await db.insert(s.career).values({ name: nonEmpty(a.name, 'Der Name'), sort: await nextSort(db, s.career) })
      return { id: res.insertId }
    }
    case 'career.update': {
      const [c] = await db.select().from(s.career).where(eq(s.career.id, a.id))
      if (!c) throw new ServiceError('Diese Laufbahn gibt es nicht.', 404)
      if (c.name === 'Anwärter' || c.name === 'Reservist') throw new ServiceError('Anwärter und Reservist sind feste Laufbahnen.')
      await db.update(s.career).set({ name: nonEmpty(a.name, 'Der Name') }).where(eq(s.career.id, a.id))
      return {}
    }
    case 'career.move': {
      const list = await db.select({ id: s.career.id }).from(s.career).orderBy(asc(s.career.sort), asc(s.career.id))
      await move(list, a.id, a.dir, (id, sort) => db.update(s.career).set({ sort }).where(eq(s.career.id, id)))
      return {}
    }
    case 'career.delete': {
      const [c] = await db.select().from(s.career).where(eq(s.career.id, a.id))
      if (!c) throw new ServiceError('Diese Laufbahn gibt es nicht.', 404)
      if (c.name === 'Anwärter' || c.name === 'Reservist') throw new ServiceError('Anwärter und Reservist sind feste Laufbahnen.')
      const [m] = await db.select({ id: s.member.id }).from(s.member).where(eq(s.member.careerId, a.id)).limit(1)
      const [t] = await db.select({ id: s.rankTrack.id }).from(s.rankTrack).where(eq(s.rankTrack.careerId, a.id)).limit(1)
      if (m || t) throw new ServiceError('Löschen geht nur, wenn niemand die Laufbahn hat und keine Rangtabelle an ihr hängt.')
      await db.transaction(async (tx) => {
        await dropRoleMappingsOf(tx, { careerIds: [a.id] })
        await tx.delete(s.career).where(eq(s.career.id, a.id))
      })
      return {}
    }
    case 'career.rule': {
      const v = {
        minRankId: a.minRankId,
        operationHours: a.operationHours,
        operationAreaId: a.operationHours ? a.operationAreaId : null,
        trainingHours: a.trainingHours,
        trainingAreaId: a.trainingHours ? a.trainingAreaId : null,
        serviceDays: a.serviceDays,
      }
      const empty = Object.values(v).every(x => x == null)
      if (empty) await db.delete(s.careerRule).where(eq(s.careerRule.careerId, a.id))
      else await db.insert(s.careerRule).values({ careerId: a.id, ...v }).onDuplicateKeyUpdate({ set: v })
      return {}
    }

    /* ---------------------------------------------------------- Aufnahme-Checkliste (AD-22) */
    case 'step.create': {
      const [res] = await db.insert(s.onboardingStep).values({ text: nonEmpty(a.text, 'Der Punkt'), sort: await nextSort(db, s.onboardingStep) })
      return { id: res.insertId }
    }
    case 'step.update':
      await db.update(s.onboardingStep).set({ text: nonEmpty(a.text, 'Der Punkt') }).where(eq(s.onboardingStep.id, a.id))
      return {}
    case 'step.move': {
      const list = await db.select({ id: s.onboardingStep.id }).from(s.onboardingStep).orderBy(asc(s.onboardingStep.sort), asc(s.onboardingStep.id))
      await move(list, a.id, a.dir, (id, sort) => db.update(s.onboardingStep).set({ sort }).where(eq(s.onboardingStep.id, id)))
      return {}
    }
    case 'step.delete':
      await db.delete(s.onboardingStep).where(eq(s.onboardingStep.id, a.id))
      return {}
    case 'takeover.rank':
      await setTakeoverRank(db, actor, a.rankId)
      return {}
  }
}
