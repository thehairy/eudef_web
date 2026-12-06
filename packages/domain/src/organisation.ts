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
  { key: 'teamspeak', no: '06.7', label: 'TeamSpeak', permission: 'teamspeak.manage' },
  { key: 'discord', no: '06.8', label: 'Discord', superuser: true },
  { key: 'wuensche', no: '06.9', label: 'Wünsche', superuser: true },
  { key: 'landingpage', no: '06.10', label: 'Landingpage', permission: 'landing.edit' },
  { key: 'briefing-vorlagen', no: '06.11', label: 'Briefing-Vorlagen', permission: 'slots.templates' },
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

/** Gruppe der Dienstposten, die keinem Bereich im Organigramm zugewiesen sind */
export const POSTS_WITHOUT_PLACE = 'Nicht im Organigramm'
/** Gruppe der Leiter-Posten der OEs */
export const POSTS_OE_LEAD = 'OE-Leitung'

export interface PostPlaces {
  /** Abteilungen in Organigramm-Reihenfolge, Einheiten ebenso */
  departments: readonly { id: number, kind: 'command' | 'staff' | 'oe', name: string, code: string, staffCode: string, sections: readonly { id: number, name: string }[] }[]
  /** Platz eines Dienstpostens im Organigramm (org_post_slot) */
  slots: readonly { postId: number, departmentId: number | null, sectionId: number | null }[]
  /** Leiter-Posten der OEs */
  oeLeadPostIds: readonly (number | null)[]
}

/**
 * Dienstposten für die Auswahl im Profil: gruppiert nach ihrem Bereich im Organigramm (Reihenfolge wie dort,
 * Beschriftung wie im Adminpanel, z. B. „B1 · Verwaltung“), danach die OE-Leitungen, zuletzt alles ohne Bereich.
 * Innerhalb einer Gruppe alphabetisch. Leere Gruppen entfallen.
 */
export function groupPostsByPlace<P extends { id: number, name: string }>(posts: readonly P[], places: PostPlaces): { label: string, posts: P[] }[] {
  const groups: { key: string, label: string, posts: P[] }[] = []
  for (const d of places.departments) {
    if (d.kind === 'oe') continue
    const short = d.staffCode || d.code || d.name
    groups.push({ key: `d${d.id}`, label: d.kind === 'command' ? `${d.name} · Kommandantur` : `${short} · Leitung`, posts: [] })
    for (const sec of d.sections) groups.push({ key: `s${sec.id}`, label: `${short} · ${sec.name || '(ohne Namen)'}`, posts: [] })
  }
  const oeLead = { key: 'oe', label: POSTS_OE_LEAD, posts: [] as P[] }
  const rest = { key: 'none', label: POSTS_WITHOUT_PLACE, posts: [] as P[] }
  groups.push(oeLead, rest)
  const byKey = new Map(groups.map(g => [g.key, g]))
  const oeLeads = new Set(places.oeLeadPostIds)
  for (const p of posts) {
    const slot = places.slots.find(sl => sl.postId === p.id)
    const key = slot?.sectionId ? `s${slot.sectionId}` : slot?.departmentId ? `d${slot.departmentId}` : null
    const target = (key ? byKey.get(key) : undefined) ?? (oeLeads.has(p.id) ? oeLead : rest)
    target.posts.push(p)
  }
  const collator = new Intl.Collator('de', { numeric: true, sensitivity: 'base' })
  return groups.filter(g => g.posts.length).map(g => ({ label: g.label, posts: g.posts.sort((a, b) => collator.compare(a.name, b.name)) }))
}
