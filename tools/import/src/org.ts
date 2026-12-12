/**
 * Organisation und Rechte aus dem Demo-Datenbestand schreiben und prüfen (Phase 4).
 *
 * Schreiben: Rechte-Katalog, Dienstposten mit Voraussetzungen, Organigramm, Leiter-Posten der OEs,
 * Dienstposten der Mitglieder, Superuser, Rechtevergabe und Aufnahme-Checkliste.
 * Prüfen: Die wirksamen Rechte jedes Mitglieds in der Datenbank müssen denen der Demo entsprechen
 * (Abnahme von Phase 4 laut Migrationsplan).
 */
import { and, eq, inArray, isNotNull, like, or, sql } from 'drizzle-orm'
import type { Database } from '@eudef/db'
import { schema as s } from '@eudef/db'
import { effectivePermissions, PERMISSIONS, type PermissionKey, withSplitPermissions } from '@eudef/domain'
import type { DemoOrgData } from './sources/demo-data.ts'

type Tx = Parameters<Parameters<Database['transaction']>[0]>[0]
type Db = Database | Tx

export const ORG_IMPORT_LOG = 'Import aus dem Demo-Datenbestand'

/* ------------------------------------------------------------------ Namen */

/** Demo-Namen → Callsign: exakt, ohne Groß-/Kleinschreibung oder über die Alias-Liste */
export function resolveCallsigns(names: Iterable<string>, callsigns: readonly string[], aliases: Record<string, string> = {}) {
  const byLower = new Map(callsigns.map(c => [c.toLowerCase(), c]))
  const resolved = new Map<string, string>()
  const unknown: string[] = []
  for (const name of names) {
    const hit = byLower.get(name.toLowerCase()) ?? (aliases[name] ? byLower.get(aliases[name].toLowerCase()) : undefined)
    if (hit) resolved.set(name, hit)
    else unknown.push(name)
  }
  return { resolved, unknown }
}

/** Hinweise zum Demo-Datenbestand, die nicht von der Datenbank abhängen (für den Probelauf) */
export function checkOrgData(org: DemoOrgData, knownCareers: readonly string[]): string[] {
  const notes: string[] = []
  const posts = new Set(org.posts.map(p => p.name))
  const keys = new Set<string>(PERMISSIONS.map(p => p.key))
  for (const d of org.departments) {
    for (const p of [...d.posts, ...d.sections.flatMap(x => x.posts)]) {
      if (!posts.has(p.post)) notes.push(`Organigramm „${d.name}“: Dienstposten „${p.post}“ fehlt in der Liste der Dienstposten.`)
    }
  }
  for (const o of org.orgUnitLeads) if (o.leadPost && !posts.has(o.leadPost)) notes.push(`OE „${o.name}“: Leiter-Posten „${o.leadPost}“ fehlt.`)
  const check = (where: string, list: string[]) => list.filter(k => !keys.has(k)).forEach(k => notes.push(`${where}: unbekanntes Recht „${k}“ (wird übersprungen).`))
  for (const [c, list] of Object.entries(org.grants.careers)) {
    if (!knownCareers.includes(c)) notes.push(`Rechte für unbekannte Laufbahn „${c}“.`)
    check(`Laufbahn ${c}`, list)
  }
  for (const [p, list] of Object.entries(org.grants.posts)) {
    if (!posts.has(p)) notes.push(`Rechte für unbekannten Dienstposten „${p}“.`)
    check(`Dienstposten ${p}`, list)
  }
  for (const [m, list] of Object.entries(org.grants.members)) check(`Mitglied ${m}`, list)
  for (const [m, list] of Object.entries(org.memberPosts)) {
    for (const p of list) if (!posts.has(p)) notes.push(`${m}: unbekannter Dienstposten „${p}“.`)
  }
  for (const p of org.posts) {
    for (const c of p.careers) if (!knownCareers.includes(c)) notes.push(`Dienstposten „${p.name}“: unbekannte Laufbahn „${c}“ als Voraussetzung.`)
  }
  return notes
}

/* ------------------------------------------------------------------ Ränge */

interface RankRow { id: number, name: string, trackCode: string, careerName: string }

/**
 * Rang zu einem Namen wie in der Demo (`trackOf`): eindeutige Namen direkt; „Hauptmann“ der Kompanieführung nur zu
 * deren Laufbahn, „Unteroffizier“ der Truppführer nur zu Trupp- und Gruppenführung, sonst bevorzugt die Zugführung,
 * sonst die erste Rangtabelle.
 */
export function pickRank(rows: readonly RankRow[], name: string, career = ''): RankRow | null {
  const c = rows.filter(r => r.name === name)
  if (c.length <= 1) return c[0] ?? null
  const byCode = (code: string) => c.find(r => r.trackCode === code)
  const k = byCode('K')
  if (k && career === k.careerName) return k
  const t = byCode('T')
  const g = rows.find(r => r.trackCode === 'G')
  if (t && (career === t.careerName || (g && career === g.careerName))) return t
  return byCode('Z') ?? c[0]!
}

async function loadRanks(db: Db): Promise<RankRow[]> {
  return db.select({ id: s.rank.id, name: s.rank.name, trackCode: s.rankTrack.code, careerName: s.career.name })
    .from(s.rank)
    .innerJoin(s.rankTrack, eq(s.rankTrack.id, s.rank.trackId))
    .innerJoin(s.career, eq(s.career.id, s.rankTrack.careerId))
    .orderBy(s.rankTrack.sort, s.rank.sort)
}

/* ------------------------------------------------------------------ Schreiben */

/** Rechte-Katalog (Tabelle `permission`) aus @eudef/domain anlegen bzw. aktualisieren */
export async function syncPermissionCatalog(db: Db): Promise<Map<string, number>> {
  for (const [sort, p] of PERMISSIONS.entries()) {
    const values = { key: p.key, name: p.name, area: p.area, description: 'description' in p ? p.description : null, sort }
    await db.insert(s.permission).values(values).onDuplicateKeyUpdate({ set: { name: values.name, area: values.area, description: values.description, sort } })
  }
  return new Map((await db.select({ id: s.permission.id, key: s.permission.key }).from(s.permission)).map(p => [p.key, p.id]))
}

/**
 * Wurde im Portal schon an Rechten (06 Rechte) oder an der Organisation (06.6) gearbeitet?
 * Dann überschreibt der Import sie nicht mehr ungefragt.
 */
export async function portalRightsEdits(db: Db): Promise<number> {
  const [grants] = await db.select({ n: sql<number>`count(*)` }).from(s.grantLog).where(isNotNull(s.grantLog.actorId))
  const [org] = await db.select({ n: sql<number>`count(*)` }).from(s.auditLog).where(like(s.auditLog.action, 'org.%'))
  return Number(grants?.n ?? 0) + Number(org?.n ?? 0)
}

export interface OrgWriteResult {
  counts: Record<string, number>
  warnings: string[]
}

export async function writeOrg(db: Database, org: DemoOrgData, opts: { aliases?: Record<string, string>, force?: boolean } = {}): Promise<OrgWriteResult> {
  return db.transaction(async (tx: Tx) => {
    const warnings: string[] = []
    const permissionId = await syncPermissionCatalog(tx)

    const edits = await portalRightsEdits(tx)
    if (edits > 0 && !opts.force) {
      throw new Error(`Im Portal wurden schon ${edits} Änderungen an Rechten oder Organisation gespeichert. Der Import würde Organisation und Rechte überschreiben; mit --force-org trotzdem ausführen.`)
    }

    const careerId = new Map((await tx.select({ id: s.career.id, name: s.career.name }).from(s.career)).map(c => [c.name, c.id]))
    const ranks = await loadRanks(tx)

    /* Dienstposten mit Voraussetzungen */
    for (const p of org.posts) {
      const minRank = p.minRank ? pickRank(ranks, p.minRank) : null
      if (p.minRank && !minRank) warnings.push(`Dienstposten „${p.name}“: Mindestrang „${p.minRank}“ unbekannt.`)
      await tx.insert(s.post).values({ name: p.name, sort: p.sort, minRankId: minRank?.id ?? null })
        .onDuplicateKeyUpdate({ set: { sort: p.sort, minRankId: minRank?.id ?? null } })
    }
    const postId = new Map((await tx.select({ id: s.post.id, name: s.post.name }).from(s.post)).map(p => [p.name, p.id]))
    const importedPostIds = org.posts.map(p => postId.get(p.name)!)
    if (importedPostIds.length) await tx.delete(s.postCareer).where(inArray(s.postCareer.postId, importedPostIds))
    const postCareers = org.posts.flatMap(p => p.careers.flatMap((c) => {
      const id = careerId.get(c)
      if (!id) {
        warnings.push(`Dienstposten „${p.name}“: Laufbahn „${c}“ unbekannt.`)
        return []
      }
      return [{ postId: postId.get(p.name)!, careerId: id }]
    }))
    if (postCareers.length) await tx.insert(s.postCareer).values(postCareers)

    /* Organigramm: wird bei jedem Lauf neu aufgebaut */
    await tx.delete(s.orgPostSlot)
    await tx.update(s.orgUnit).set({ sectionId: null })
    await tx.delete(s.orgDepartment)
    let slotSort = 0
    const insertSlots = async (list: { post: string, title: string, target: number }[], where: { departmentId?: number, sectionId?: number }) => {
      for (const p of list) {
        const id = postId.get(p.post)
        if (!id) {
          warnings.push(`Organigramm: Dienstposten „${p.post}“ unbekannt.`)
          continue
        }
        await tx.insert(s.orgPostSlot).values({ postId: id, ...where, title: p.title, target: p.target, sort: slotSort++ })
      }
    }
    for (const [sort, d] of org.departments.entries()) {
      const [res] = await tx.insert(s.orgDepartment).values({ kind: d.kind, code: d.code, staffCode: d.staffCode, name: d.name, echelon: d.echelon, sort })
      const departmentId = res.insertId
      await insertSlots(d.posts, { departmentId })
      for (const [j, sec] of d.sections.entries()) {
        const [r2] = await tx.insert(s.orgSection).values({ departmentId, name: sec.name, sort: j })
        await insertSlots(sec.posts, { departmentId, sectionId: r2.insertId })
      }
    }

    /* Leiter-Posten der OEs */
    for (const o of org.orgUnitLeads) {
      const [res] = await tx.update(s.orgUnit).set({ leadPostId: o.leadPost ? postId.get(o.leadPost) ?? null : null }).where(eq(s.orgUnit.name, o.name))
      if (res.affectedRows === 0) warnings.push(`OE „${o.name}“ gibt es in der Datenbank nicht.`)
    }

    /* Mitglieder: Dienstposten und Superuser */
    const people = await tx.select({ id: s.member.id, callsign: s.member.callsign }).from(s.member).where(eq(s.member.kind, 'person'))
    const idByCallsign = new Map(people.map(p => [p.callsign, p.id]))
    const names = new Set([...Object.keys(org.memberPosts), ...org.superusers, ...Object.keys(org.grants.members)])
    const { resolved, unknown } = resolveCallsigns(names, people.map(p => p.callsign), opts.aliases)
    for (const n of unknown) warnings.push(`Demo-Mitglied „${n}“ hat keine Akte in der Datenbank (übersprungen).`)
    const memberIdOf = (name: string) => {
      const c = resolved.get(name)
      return c ? idByCallsign.get(c) ?? null : null
    }

    const memberPosts: { memberId: number, postId: number }[] = []
    const touched: number[] = []
    for (const [name, list] of Object.entries(org.memberPosts)) {
      const memberId = memberIdOf(name)
      if (!memberId) continue
      touched.push(memberId)
      for (const p of new Set(list)) {
        const id = postId.get(p)
        if (id) memberPosts.push({ memberId, postId: id })
        else warnings.push(`${name}: Dienstposten „${p}“ unbekannt.`)
      }
    }
    if (touched.length) await tx.delete(s.memberPost).where(inArray(s.memberPost.memberId, touched))
    if (memberPosts.length) await tx.insert(s.memberPost).values(memberPosts)

    const superIds = org.superusers.map(memberIdOf).filter((x): x is number => x !== null)
    if (superIds.length === 0) warnings.push('Kein Superuser aus der Demo gefunden – die bisherigen bleiben.')
    else {
      await tx.update(s.member).set({ isSuperuser: false }).where(eq(s.member.isSuperuser, true))
      await tx.update(s.member).set({ isSuperuser: true }).where(inArray(s.member.id, superIds))
    }

    /* Rechtevergabe */
    const grantMemberIds = Object.keys(org.grants.members).map(memberIdOf).filter((x): x is number => x !== null)
    await tx.delete(s.permissionGrant).where(or(isNotNull(s.permissionGrant.careerId), isNotNull(s.permissionGrant.postId)))
    if (grantMemberIds.length) await tx.delete(s.permissionGrant).where(inArray(s.permissionGrant.memberId, grantMemberIds))
    const grants: { permissionId: number, careerId?: number, postId?: number, memberId?: number }[] = []
    const push = (keys: string[], target: { careerId?: number, postId?: number, memberId?: number }) => {
      // Der Altbestand kennt abgespaltene Funktionen noch nicht: „Missionen erstellen“ bringt Ausbildung/Manöver mit
      for (const k of withSplitPermissions(keys)) {
        const id = permissionId.get(k)
        if (id) grants.push({ permissionId: id, ...target })
      }
    }
    for (const [c, keys] of Object.entries(org.grants.careers)) {
      const id = careerId.get(c)
      if (id) push(keys, { careerId: id })
      else warnings.push(`Rechte der Laufbahn „${c}“ übersprungen: Laufbahn unbekannt.`)
    }
    for (const [p, keys] of Object.entries(org.grants.posts)) {
      const id = postId.get(p)
      if (id) push(keys, { postId: id })
      else warnings.push(`Rechte des Dienstpostens „${p}“ übersprungen: Dienstposten unbekannt.`)
    }
    for (const [m, keys] of Object.entries(org.grants.members)) {
      const id = memberIdOf(m)
      if (id) push(keys, { memberId: id })
    }
    if (grants.length) await tx.insert(s.permissionGrant).values(grants)
    await tx.insert(s.grantLog).values({ actorId: null, text: ORG_IMPORT_LOG, data: { grants: grants.length } })

    /* Aufnahme-Checkliste: fehlende Punkte ergänzen, nie löschen (Fortschritt hängt daran) */
    const steps = await tx.select({ id: s.onboardingStep.id, text: s.onboardingStep.text }).from(s.onboardingStep)
    for (const [sort, text] of org.onboardingSteps.entries()) {
      const hit = steps.find(x => x.text === text)
      if (hit) await tx.update(s.onboardingStep).set({ sort }).where(eq(s.onboardingStep.id, hit.id))
      else await tx.insert(s.onboardingStep).values({ text, sort })
    }

    /* Bestätigter Urlaub: nur ergänzen, wenn die Person noch keinen gleichen Eintrag hat */
    let leaves = 0
    for (const l of org.leaves ?? []) {
      const memberId = memberIdOf(l.name)
      if (!memberId) {
        warnings.push(`Urlaub: Demo-Mitglied „${l.name}“ hat keine Akte in der Datenbank (übersprungen).`)
        continue
      }
      const existing = await tx.select({ id: s.leave.id, fromOn: s.leave.fromOn, toOn: s.leave.toOn, reason: s.leave.reason }).from(s.leave).where(eq(s.leave.memberId, memberId))
      if (existing.some(e => e.fromOn === l.fromOn && e.toOn === l.toOn && e.reason === l.reason)) continue
      await tx.insert(s.leave).values({ memberId, fromOn: l.fromOn, toOn: l.toOn, reason: l.reason.slice(0, 255), status: 'approved' })
      leaves++
    }

    return {
      counts: {
        'Urlaub (neu)': leaves,
        'Dienstposten': org.posts.length,
        'Abteilungen': org.departments.length,
        'Dienstposten-Zuordnungen': memberPosts.length,
        'Superuser': superIds.length,
        'Rechte-Vergaben': grants.length,
        'Aufnahme-Punkte': org.onboardingSteps.length,
      },
      warnings,
    }
  })
}

/* ------------------------------------------------------------------ Prüfen */

export interface PermissionDiff {
  callsign: string
  careerDb: string | null
  careerDemo: string
  missing: PermissionKey[]
  extra: PermissionKey[]
}

/** Wirksame Rechte aller Mitglieder aus der Datenbank, wie das Portal sie berechnet */
export async function databasePermissions(db: Db): Promise<Map<string, { career: string | null, keys: Set<PermissionKey> }>> {
  const people = await db.select({ id: s.member.id, callsign: s.member.callsign, isSuperuser: s.member.isSuperuser, career: s.career.name })
    .from(s.member).leftJoin(s.career, eq(s.career.id, s.member.careerId)).where(eq(s.member.kind, 'person'))
  const posts = await db.select({ memberId: s.memberPost.memberId, name: s.post.name }).from(s.memberPost).innerJoin(s.post, eq(s.post.id, s.memberPost.postId))
  const rows = await db.select({ key: s.permission.key, career: s.career.name, post: s.post.name, memberId: s.permissionGrant.memberId })
    .from(s.permissionGrant)
    .innerJoin(s.permission, eq(s.permission.id, s.permissionGrant.permissionId))
    .leftJoin(s.career, eq(s.career.id, s.permissionGrant.careerId))
    .leftJoin(s.post, eq(s.post.id, s.permissionGrant.postId))
  const byCareer: Record<string, string[]> = {}
  const byPost: Record<string, string[]> = {}
  const byMember = new Map<number, string[]>()
  for (const r of rows) {
    if (r.career) (byCareer[r.career] ??= []).push(r.key)
    else if (r.post) (byPost[r.post] ??= []).push(r.key)
    else if (r.memberId) byMember.set(r.memberId, [...(byMember.get(r.memberId) ?? []), r.key])
  }
  const out = new Map<string, { career: string | null, keys: Set<PermissionKey> }>()
  for (const p of people) {
    const eff = effectivePermissions(
      { isSuperuser: p.isSuperuser, career: p.career, posts: posts.filter(x => x.memberId === p.id).map(x => x.name) },
      { byCareer, byPost, direct: byMember.get(p.id) ?? [] },
    )
    out.set(p.callsign, { career: p.career, keys: new Set(eff.keys()) })
  }
  return out
}

/** Wirksame Rechte laut Demo (`permsOf`): Superuser ∪ Laufbahn ∪ Dienstposten ∪ direkt */
export function demoPermissions(org: DemoOrgData): Map<string, Set<PermissionKey>> {
  const out = new Map<string, Set<PermissionKey>>()
  for (const name of Object.keys(org.memberPosts)) {
    const eff = effectivePermissions(
      { isSuperuser: org.superusers.includes(name), career: org.memberCareers[name] ?? null, posts: org.memberPosts[name] ?? [] },
      { byCareer: org.grants.careers, byPost: org.grants.posts, direct: org.grants.members[name] ?? [] },
    )
    out.set(name, new Set(withSplitPermissions(eff.keys()) as PermissionKey[]))
  }
  return out
}

export async function verifyPermissions(db: Db, org: DemoOrgData, aliases: Record<string, string> = {}) {
  const fromDb = await databasePermissions(db)
  const fromDemo = demoPermissions(org)
  const { resolved, unknown } = resolveCallsigns(fromDemo.keys(), [...fromDb.keys()], aliases)
  const diffs: PermissionDiff[] = []
  for (const [name, expected] of fromDemo) {
    const callsign = resolved.get(name)
    if (!callsign) continue
    const actual = fromDb.get(callsign)!
    const missing = [...expected].filter(k => !actual.keys.has(k))
    const extra = [...actual.keys].filter(k => !expected.has(k))
    if (missing.length || extra.length) diffs.push({ callsign, careerDb: actual.career, careerDemo: org.memberCareers[name] ?? '', missing, extra })
  }
  const notInDemo = [...fromDb.keys()].filter(c => ![...resolved.values()].includes(c))
  return { compared: resolved.size, diffs, unknown, notInDemo }
}

/** Nur für Tests: Rechte-Vergaben einer Laufbahn oder eines Postens */
export async function grantsOf(db: Db, target: { careerId?: number, postId?: number }) {
  const where = target.careerId ? eq(s.permissionGrant.careerId, target.careerId) : eq(s.permissionGrant.postId, target.postId!)
  return (await db.select({ key: s.permission.key }).from(s.permissionGrant)
    .innerJoin(s.permission, eq(s.permission.id, s.permissionGrant.permissionId))
    .where(and(where))).map(r => r.key).sort()
}
