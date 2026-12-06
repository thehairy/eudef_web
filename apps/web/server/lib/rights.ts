/**
 * 06 Rechte (nur Superuser, AD-01, AD-02): Funktionen je Laufbahn, Dienstposten und Mitglied,
 * Superuser, Übersicht und Änderungsprotokoll (grant_log).
 */
import { and, asc, desc, eq, inArray, isNull, schema as s } from '@eudef/db'
import { compareByRank, effectivePermissions, type GrantSource, isPermissionKey, PERMISSIONS, superuserRemoveBlocker } from '@eudef/domain'
import { type Actor, ServiceError } from './member-admin.ts'
import { type Db, loadPeople, loadRanks } from './people.ts'

/**
 * Füllt die Tabelle `permission` aus @eudef/domain PERMISSIONS, falls Funktionen fehlen
 * (frische Datenbank ohne Import). Vorhandene Bezeichnungen und Beschreibungen bleiben unangetastet:
 * Die Datenbank ist die Quelle der Texte, der Code liefert nur den Startwert. Erst ein Import
 * (`syncPermissionCatalog`) setzt sie wieder auf den Stand im Code.
 */
export async function ensurePermissionCatalog(db: Db) {
  const rows = await db.select({ key: s.permission.key }).from(s.permission)
  const have = new Set(rows.map(r => r.key))
  for (const [sort, p] of PERMISSIONS.entries()) {
    if (have.has(p.key)) continue
    await db.insert(s.permission).values({ key: p.key, name: p.name, area: p.area, description: 'description' in p ? p.description : null, sort })
      .onDuplicateKeyUpdate({ set: { name: p.name } })
  }
}

/** Funktionen in Katalog-Reihenfolge mit den Texten aus der Datenbank; nur Schlüssel, die der Code kennt */
async function permissionRows(db: Db) {
  await ensurePermissionCatalog(db)
  const rows = await db.select({ key: s.permission.key, name: s.permission.name, area: s.permission.area, description: s.permission.description })
    .from(s.permission).orderBy(asc(s.permission.sort), asc(s.permission.id))
  return rows.filter(r => isPermissionKey(r.key)).map(r => ({ ...r, description: r.description ?? '' }))
}

export type GrantTarget = { career: number } | { post: number } | { member: number }

async function grantRows(db: Db) {
  return db.select({
    key: s.permission.key,
    careerId: s.permissionGrant.careerId,
    postId: s.permissionGrant.postId,
    memberId: s.permissionGrant.memberId,
  }).from(s.permissionGrant).innerJoin(s.permission, eq(s.permission.id, s.permissionGrant.permissionId))
}

function sourceText(src: GrantSource): string {
  switch (src.kind) {
    case 'superuser': return 'Superuser'
    case 'career': return `Laufbahn ${src.name}`
    case 'post': return `Dienstposten ${src.name}`
    case 'member': return 'direkt'
  }
}

export async function rightsData(db: Db) {
  const ranks = await loadRanks(db)
  const [permissions, grants, careers, posts, people, log] = await Promise.all([
    permissionRows(db),
    grantRows(db),
    db.select({ id: s.career.id, name: s.career.name }).from(s.career).orderBy(asc(s.career.sort)),
    db.select({ id: s.post.id, name: s.post.name }).from(s.post).orderBy(asc(s.post.sort), asc(s.post.id)),
    loadPeople(db, { ranks }),
    db.select({ id: s.grantLog.id, at: s.grantLog.at, text: s.grantLog.text, actor: s.member.callsign })
      .from(s.grantLog).leftJoin(s.member, eq(s.member.id, s.grantLog.actorId))
      .orderBy(desc(s.grantLog.at), desc(s.grantLog.id)).limit(200),
  ])
  const careerName = new Map(careers.map(c => [c.id, c.name]))
  const postName = new Map(posts.map(p => [p.id, p.name]))
  const byCareer: Record<string, string[]> = {}
  const byPost: Record<string, string[]> = {}
  for (const g of grants) {
    if (g.careerId) (byCareer[careerName.get(g.careerId)!] ??= []).push(g.key)
    else if (g.postId) (byPost[postName.get(g.postId)!] ??= []).push(g.key)
  }
  const members = people.filter(p => !p.dischargedOn).sort(compareByRank).map((p) => {
    const direct = grants.filter(g => g.memberId === p.id).map(g => g.key)
    const effective = effectivePermissions({ isSuperuser: p.isSuperuser, career: p.career, posts: p.posts }, { byCareer, byPost, direct })
    return {
      id: p.id,
      callsign: p.callsign,
      career: p.career,
      posts: p.posts,
      isSuperuser: p.isSuperuser,
      direct,
      effective: Object.fromEntries([...effective].map(([k, src]) => [k, src.map(sourceText)])),
    }
  })
  return {
    permissions,
    careers: careers.map(c => ({ ...c, keys: byCareer[c.name] ?? [] })),
    posts: posts.map(p => ({ ...p, keys: byPost[p.name] ?? [] })),
    members,
    superusers: members.filter(m => m.isSuperuser).map(m => ({ id: m.id, callsign: m.callsign })),
    /** Übersicht: je Funktion, wer sie hat und worüber */
    overview: permissions.map(p => ({
      key: p.key,
      holders: members.filter(m => m.effective[p.key]).map(m => ({ id: m.id, callsign: m.callsign, via: m.effective[p.key]! })),
    })),
    log,
  }
}

export type RightsData = Awaited<ReturnType<typeof rightsData>>

export const PERMISSION_NAME_MAX = 128
export const PERMISSION_DESCRIPTION_MAX = 2000

/**
 * Bezeichnung und Beschreibung einer Funktion im Adminpanel ändern; landet im Protokoll.
 * Bereich, Schlüssel und Reihenfolge bleiben Sache des Codes. Ein Import setzt die Texte zurück.
 */
export async function setPermissionText(db: Db, actor: Actor, input: { permission: string, name: string, description: string }) {
  if (!isPermissionKey(input.permission)) throw new ServiceError('Unbekannte Funktion.')
  const name = input.name.trim()
  const description = input.description.trim()
  if (!name) throw new ServiceError('Die Bezeichnung darf nicht leer sein.')
  if (name.length > PERMISSION_NAME_MAX) throw new ServiceError(`Die Bezeichnung darf höchstens ${PERMISSION_NAME_MAX} Zeichen haben.`)
  if (description.length > PERMISSION_DESCRIPTION_MAX) throw new ServiceError(`Die Beschreibung darf höchstens ${PERMISSION_DESCRIPTION_MAX} Zeichen haben.`)
  await ensurePermissionCatalog(db)
  const [perm] = await db.select({ id: s.permission.id, name: s.permission.name, description: s.permission.description })
    .from(s.permission).where(eq(s.permission.key, input.permission)).limit(1)
  if (!perm) throw new ServiceError('Die Funktion fehlt in der Datenbank. Bitte den Import einmal laufen lassen.', 500)
  const changed: string[] = []
  if (name !== perm.name) changed.push(`Bezeichnung „${perm.name}“ → „${name}“`)
  if (description !== (perm.description ?? '')) changed.push('Beschreibung geändert')
  if (!changed.length) return
  await db.transaction(async (tx) => {
    await tx.update(s.permission).set({ name, description: description || null }).where(eq(s.permission.id, perm.id))
    await tx.insert(s.grantLog).values({
      actorId: actor.id,
      text: `Funktion ${name}: ${changed.join(', ')}`.slice(0, 512),
      data: { permission: input.permission, before: { name: perm.name, description: perm.description }, after: { name, description: description || null } },
    })
  })
}

/** Funktion einer Laufbahn, einem Dienstposten oder einem Mitglied geben oder nehmen; landet im Protokoll */
export async function setGrant(db: Db, actor: Actor, input: { permission: string, target: GrantTarget, on: boolean }) {
  if (!isPermissionKey(input.permission)) throw new ServiceError('Unbekannte Funktion.')
  await ensurePermissionCatalog(db)
  const [perm] = await db.select({ id: s.permission.id, name: s.permission.name }).from(s.permission).where(eq(s.permission.key, input.permission)).limit(1)
  if (!perm) throw new ServiceError('Die Funktion fehlt in der Datenbank. Bitte den Import einmal laufen lassen.', 500)

  let label: string
  let cond
  let values: { careerId?: number, postId?: number, memberId?: number }
  const t = input.target
  if ('career' in t) {
    const [c] = await db.select({ name: s.career.name }).from(s.career).where(eq(s.career.id, t.career)).limit(1)
    if (!c) throw new ServiceError('Diese Laufbahn gibt es nicht.', 404)
    label = `Laufbahn ${c.name}`
    cond = and(eq(s.permissionGrant.careerId, t.career), isNull(s.permissionGrant.postId), isNull(s.permissionGrant.memberId))
    values = { careerId: t.career }
  }
  else if ('post' in t) {
    const [p] = await db.select({ name: s.post.name }).from(s.post).where(eq(s.post.id, t.post)).limit(1)
    if (!p) throw new ServiceError('Diesen Dienstposten gibt es nicht.', 404)
    label = `Dienstposten ${p.name}`
    cond = and(eq(s.permissionGrant.postId, t.post), isNull(s.permissionGrant.careerId), isNull(s.permissionGrant.memberId))
    values = { postId: t.post }
  }
  else {
    const [m] = await db.select({ callsign: s.member.callsign }).from(s.member).where(and(eq(s.member.id, t.member), eq(s.member.kind, 'person'))).limit(1)
    if (!m) throw new ServiceError('Diese Person gibt es nicht.', 404)
    label = m.callsign
    cond = and(eq(s.permissionGrant.memberId, t.member), isNull(s.permissionGrant.careerId), isNull(s.permissionGrant.postId))
    values = { memberId: t.member }
  }

  await db.transaction(async (tx) => {
    const [existing] = await tx.select({ id: s.permissionGrant.id }).from(s.permissionGrant)
      .where(and(eq(s.permissionGrant.permissionId, perm.id), cond)).limit(1)
    if (input.on === !!existing) return
    if (input.on) await tx.insert(s.permissionGrant).values({ permissionId: perm.id, ...values })
    else await tx.delete(s.permissionGrant).where(eq(s.permissionGrant.id, existing!.id))
    await tx.insert(s.grantLog).values({
      actorId: actor.id,
      text: `${label}: „${perm.name}“ ${input.on ? 'vergeben' : 'entzogen'}`,
      data: { permission: input.permission, target: t, on: input.on },
    })
  })
}

/** Superuser hinzufügen oder entfernen (AD-02: nicht sich selbst, mindestens einer bleibt) */
export async function setSuperuser(db: Db, actor: Actor, memberId: number, on: boolean) {
  const [m] = await db.select({ callsign: s.member.callsign, isSuperuser: s.member.isSuperuser, dischargedOn: s.member.dischargedOn })
    .from(s.member).where(and(eq(s.member.id, memberId), eq(s.member.kind, 'person'))).limit(1)
  if (!m) throw new ServiceError('Diese Person gibt es nicht.', 404)
  if (on) {
    if (m.isSuperuser) return
    if (m.dischargedOn) throw new ServiceError('Entlassene können keine Superuser sein.', 409)
  }
  else {
    const supers = await db.select({ id: s.member.id }).from(s.member).where(and(eq(s.member.isSuperuser, true), isNull(s.member.dischargedOn)))
    const blocker = superuserRemoveBlocker({ superusers: supers.map(x => x.id), target: memberId, actor: actor.id })
    if (blocker) throw new ServiceError(blocker, 409)
  }
  await db.transaction(async (tx) => {
    await tx.update(s.member).set({ isSuperuser: on }).where(eq(s.member.id, memberId))
    await tx.insert(s.grantLog).values({ actorId: actor.id, text: `${m.callsign}: Superuser ${on ? 'hinzugefügt' : 'entfernt'}`, data: { superuser: memberId, on } })
  })
}

/** Vergaben einer Laufbahn, eines Postens oder Mitglieds entfernen (vor dem Löschen, da ohne FK-Aktion) */
export async function dropGrantsOf(db: Db, target: { postIds?: number[], careerIds?: number[] }) {
  if (target.postIds?.length) await db.delete(s.permissionGrant).where(inArray(s.permissionGrant.postId, target.postIds))
  if (target.careerIds?.length) await db.delete(s.permissionGrant).where(inArray(s.permissionGrant.careerId, target.careerIds))
}
