import { PERMISSION_KEYS, type PermissionKey } from './permissions.ts'

/** Quellen eines Rechts, wie sie 06 Rechte unter „über“ anzeigt. */
export type GrantSource
  = | { kind: 'superuser' }
    | { kind: 'career', name: string }
    | { kind: 'post', name: string }
    | { kind: 'member' }

export interface PermissionSubject {
  isSuperuser: boolean
  career: string | null
  posts: readonly string[]
}

export interface GrantTable {
  byCareer: Readonly<Record<string, readonly string[]>>
  byPost: Readonly<Record<string, readonly string[]>>
  /** Direkte Vergabe an genau diese Person. */
  direct: readonly string[]
}

/**
 * Wirksame Rechte = Vereinigung aus Superuser, Laufbahn, Dienstposten und direkter Vergabe.
 * Liefert je Recht die Quellen, damit die Oberfläche „effektiv“ und „über“ zeigen kann.
 * Unbekannte Schlüssel in der Vergabe werden ignoriert.
 */
export function effectivePermissions(subject: PermissionSubject, grants: GrantTable): Map<PermissionKey, GrantSource[]> {
  const result = new Map<PermissionKey, GrantSource[]>()
  const add = (key: string, source: GrantSource) => {
    if (!PERMISSION_KEYS.includes(key as PermissionKey)) return
    const list = result.get(key as PermissionKey)
    if (list) list.push(source)
    else result.set(key as PermissionKey, [source])
  }

  if (subject.isSuperuser) {
    for (const key of PERMISSION_KEYS) add(key, { kind: 'superuser' })
  }
  if (subject.career) {
    for (const key of grants.byCareer[subject.career] ?? []) add(key, { kind: 'career', name: subject.career })
  }
  for (const post of subject.posts) {
    for (const key of grants.byPost[post] ?? []) add(key, { kind: 'post', name: post })
  }
  for (const key of grants.direct) add(key, { kind: 'member' })
  return result
}

export function hasPermission(effective: ReadonlyMap<PermissionKey, unknown>, key: PermissionKey): boolean {
  return effective.has(key)
}
