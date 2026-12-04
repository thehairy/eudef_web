import type { PermissionKey } from './permissions.ts'

/** Organisation: OEs, Leiter-Posten, Superuser, Adminpanel (Funktionsdokumentation 03.2, 06, 06.6). */

/** Name der OE ohne Zuordnung; sie bleibt immer und hat keine Leitung (MG-18, AD-19) */
export const UNASSIGNED_OE = 'Ohne Zuordnung'

/** Standardrechte eines neuen OE-Leiter-Postens (MG-17, AD-18) */
export const OE_LEAD_DEFAULT_PERMISSIONS: readonly PermissionKey[] = ['person.leave', 'member.onboard', 'person.notes']

/** Kurzname im Organigramm und in Listen: „1. Organisationseinheit“ → „1. OE“ */
export function oeShortName(name: string): string {
  return name.replace('Organisationseinheit', 'OE')
}

/** Leiter-Posten einer OE: „Leiter 1. OE“, „Leiter Reserve“ (AD-18) */
export function oeLeadPostName(oeName: string): string {
  return `Leiter ${oeShortName(oeName)}`
}

/** OE löschen nur, wenn leer und nicht „Ohne Zuordnung“ (AD-19). Liefert den Grund oder null. */
export function orgUnitDeleteBlocker(unit: { kind: 'oe' | 'reserve' | 'unassigned', memberCount: number }): string | null {
  if (unit.kind === 'unassigned') return `„${UNASSIGNED_OE}“ bleibt immer bestehen.`
  if (unit.memberCount > 0) return 'Nur leere OEs lassen sich löschen.'
  return null
}

/** Dienstposten löschen nur ohne Inhaber (AD-20); OE-Leiter-Posten nur über die OE */
export function postDeleteBlocker(post: { holderCount: number, isOeLead: boolean }): string | null {
  if (post.isOeLead) return 'Der Posten gehört zu einer OE – im Reiter „OEs“ entfernen.'
  if (post.holderCount > 0) return 'Nur Dienstposten ohne Inhaber lassen sich löschen.'
  return null
}

/** Superuser entfernen (AD-02): nicht sich selbst, mindestens einer bleibt */
export function superuserRemoveBlocker(input: { superusers: readonly number[], target: number, actor: number }): string | null {
  if (input.target === input.actor) return 'Du kannst dich nicht selbst als Superuser entfernen.'
  if (!input.superusers.includes(input.target)) return 'Diese Person ist kein Superuser.'
  if (input.superusers.length <= 1) return 'Mindestens ein Superuser muss bleiben.'
  return null
}

/** Unterpunkte des Adminpanels mit ihrem Recht, in der Reihenfolge der Demo (NV-04) */
export const ADMIN_AREAS = [
  { key: 'rechte', no: '06', label: 'Rechte', superuser: true },
  { key: 'slotvorlagen', no: '06.1', label: 'Slotvorlagen', permission: 'slots.templates' },
  { key: 'rollen', no: '06.2', label: 'Rollen & Bereiche', permission: 'slots.templates' },
  { key: 'katalog', no: '06.3', label: 'Karten & Loadouts', permission: 'catalog.edit' },
  { key: 'raenge', no: '06.4', label: 'Ränge & Beförderung', permission: 'ranks.edit' },
  { key: 'sanktionen', no: '06.5', label: 'Sanktionen', permission: 'sanctions.rules' },
  { key: 'organisation', no: '06.6', label: 'Organisation', permission: 'org.edit' },
] as const satisfies readonly { key: string, no: string, label: string, superuser?: true, permission?: PermissionKey }[]

export type AdminAreaKey = (typeof ADMIN_AREAS)[number]['key']

/** Sichtbare Unterpunkte des Adminpanels; „Rechte“ nur für Superuser (NV-05) */
export function adminAreas(perms: readonly PermissionKey[], isSuperuser: boolean) {
  return ADMIN_AREAS.filter(a => ('superuser' in a ? isSuperuser : perms.includes(a.permission)))
}

/** „Adminpanel“ führt zum ersten erlaubten Unterpunkt, oder null ohne jedes Recht darin (NV-04) */
export function adminHome(perms: readonly PermissionKey[], isSuperuser: boolean): AdminAreaKey | null {
  return adminAreas(perms, isSuperuser)[0]?.key ?? null
}
