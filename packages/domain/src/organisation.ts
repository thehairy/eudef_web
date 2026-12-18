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

/**
 * Bereiche des Adminpanels: In der Navigation steht je Bereich ein Punkt (06.1 bis 06.4), die Seiten darin
 * erscheinen oben als Reiter. Wunsch thehairy 06.12.2026: alles zu Missionen in einem Menü, externe Verbindungen
 * (Discord, TeamSpeak) in einem anderen.
 */
export const ADMIN_GROUPS = [
  { key: 'missionen', no: '06.1', label: 'Missionen' },
  /* Eigener Menüpunkt (Wunsch thehairy 07.12.2026); Schlüssel = Seite, damit der Link direkt auf die Seite führt */
  { key: 'rollen', no: '06.2', label: 'Rollen & Bereiche' },
  { key: 'personal', no: '06.3', label: 'Personal' },
  { key: 'verbindungen', no: '06.4', label: 'Verbindungen' },
  { key: 'portal', no: '06.5', label: 'Portal & Rechte' },
  /* Punkteshop (Plan 09.12.2026): Katalog, Anfragen, Käufe, Aktionen, Credits, Statistik, Spenden */
  { key: 'shop', no: '06.6', label: 'Shop' },
] as const satisfies readonly { key: string, no: string, label: string }[]

export type AdminGroupKey = (typeof ADMIN_GROUPS)[number]['key']

/** Seiten des Adminpanels mit Bereich und Recht, in der Reihenfolge der Reiter */
export const ADMIN_AREAS = [
  { key: 'slotvorlagen', group: 'missionen', label: 'Team-Vorlagen', permission: 'slots.templates' },
  { key: 'presets', group: 'missionen', label: 'Presets', permission: 'slots.templates' },
  { key: 'begrenzungen', group: 'missionen', label: 'Begrenzungen', permission: 'slots.templates' },
  { key: 'briefing-vorlagen', group: 'missionen', label: 'Briefing-Vorlagen', permission: 'slots.templates' },
  { key: 'rollen', group: 'rollen', label: 'Rollen & Bereiche', permission: 'slots.templates' },
  { key: 'aar-fragen', group: 'missionen', label: 'AAR-Fragen', permission: 'aar.questions' },
  /* AAR-Statistik ist seit 08.12.2026 für alle unter 02.2 Statistik (/portal/statistik) */
  { key: 'katalog', group: 'missionen', label: 'Karten & Loadouts', permission: 'catalog.edit' },
  /* Arsenal (Punkteshop Paket 1): Waffenklassen und Ränge in der Arma-DB; ansehen oder bearbeiten */
  { key: 'arsenal', group: 'missionen', label: 'Arsenal', permission: 'arsenal.view', also: ['arsenal.edit'] },
  /* Allgemeine Einstellungen zu Missionen: UP-Zeiten relativ zum Beginn, Slot-Sperre ab Beginn */
  { key: 'einstellungen', group: 'missionen', label: 'Einstellungen', permission: 'mission.manage' },
  { key: 'organisation', group: 'personal', label: 'Organisation', permission: 'org.edit' },
  { key: 'raenge', group: 'personal', label: 'Ränge & Beförderung', permission: 'ranks.edit' },
  { key: 'sanktionen', group: 'personal', label: 'Sanktionen', permission: 'sanctions.rules' },
  /* AAR Schritt 7: Prüfen, Mentoren und Bogen je Rang; sichtbar mit einem der drei Rechte */
  { key: 'anwaerter', group: 'personal', label: 'Anwärter', permission: 'aar.candidate.decide', also: ['candidate.mentor', 'ranks.edit'] },
  /* WUN-51: allgemeine Wünsche an den Clan (Wunschwand), Eingang und Einstellungen */
  { key: 'wunschwand', group: 'personal', label: 'Wunschwand', permission: 'wishes.clan' },
  { key: 'discord', group: 'verbindungen', label: 'Discord', permission: 'discord.manage' },
  { key: 'teamspeak', group: 'verbindungen', label: 'TeamSpeak', permission: 'teamspeak.manage' },
  /* WUN-82: je Verbindung ein eigenes Recht, das die ganze Seite samt Zugangsdaten verwaltet. Skilltree-Verknüpfungen bestätigen auch alle mit „Meilensteine vergeben“ */
  /* Arma-3-Server mit Adresse und Passwort (Wunsch thehairy 09.12.2026), Auswahl je Mission */
  { key: 'gameserver', group: 'verbindungen', label: 'Gameserver', permission: 'gameserver.manage' },
  { key: 'skilltree', group: 'verbindungen', label: 'Skilltree', permission: 'skilltree.manage', also: ['training.milestones'] },
  /* Meldungen schreiben alle mit „Serverstatus: Meldungen schreiben“, Prüfungen und Discord nur Superuser */
  { key: 'status', group: 'verbindungen', label: 'Status', permission: 'status.manage' },
  { key: 'rechte', group: 'portal', label: 'Rechte', superuser: true },
  /* Reihenfolge, Bezeichnung und Sichtbarkeit (Alle, Superuser + Tester, nur Superuser) der Navigation */
  { key: 'navigation', group: 'portal', label: 'Navigation', superuser: true },
  { key: 'landingpage', group: 'portal', label: 'Landingpage', permission: 'landing.edit' },
  { key: 'jahresrueckblick', group: 'portal', label: 'Jahresrückblick', superuser: true },
  { key: 'bingo', group: 'portal', label: 'Bingo', permission: 'bingo.manage' },
  { key: 'galerie', group: 'portal', label: 'Galerie', permission: 'gallery.moderate' },
  /* Punkteshop Paket 2: Regeln, Konten, manuelle Buchung */
  { key: 'produkte', group: 'shop', label: 'Katalog', permission: 'shop.catalog' },
  { key: 'individuell', group: 'shop', label: 'Individuelle Items', permission: 'shop.custom' },
  { key: 'dienstleistungen', group: 'shop', label: 'Dienstleistungen', permission: 'shop.services' },
  { key: 'kaeufe', group: 'shop', label: 'Käufe', permission: 'shop.purchases' },
  { key: 'aktionen', group: 'shop', label: 'Aktionen & Gutscheine', superuser: true },
  { key: 'credits', group: 'shop', label: 'Credits', superuser: true },
  { key: 'spenden', group: 'shop', label: 'Spenden', superuser: true },
  /* Paket 6: Angebote freigeben (Dienstleistungen verwalten), Streit klären (Standard: Käufe bestätigen und erstatten) */
  { key: 'marktplatz', group: 'shop', label: 'Marktplatz', permission: 'shop.services', also: ['shop.purchases'] },
] as const satisfies readonly { key: string, group: AdminGroupKey, label: string, superuser?: true, permission?: PermissionKey, also?: readonly PermissionKey[] }[]

export type AdminAreaKey = (typeof ADMIN_AREAS)[number]['key']
type AdminArea = (typeof ADMIN_AREAS)[number]

/** Sichtbare Seiten des Adminpanels; „Rechte“, „Discord“, „Wünsche“ nur für Superuser (NV-05) */
export function adminAreas(perms: readonly PermissionKey[], isSuperuser: boolean, group?: AdminGroupKey): AdminArea[] {
  return ADMIN_AREAS.filter(a => (!group || a.group === group) && ('superuser' in a ? isSuperuser : areaPermissions(a).some(p => perms.includes(p))))
}

/** Rechte, mit denen eine Seite sichtbar ist (eins genügt) */
export function areaPermissions(a: AdminArea): PermissionKey[] {
  if ('superuser' in a) return []
  return [a.permission, ...('also' in a ? a.also : [])]
}

/** Bereich einer Seite des Adminpanels anhand ihres Pfadsegments (z. B. „rollen“), sonst null */
export function adminGroupOf(key: string): AdminGroupKey | null {
  return ADMIN_AREAS.find(a => a.key === key)?.group ?? null
}

/** Rechte, mit denen ein Bereich sichtbar ist (für die Navigation); Superuser sehen jeden Bereich */
export function adminGroupPermissions(group: AdminGroupKey): PermissionKey[] {
  return [...new Set(ADMIN_AREAS.filter(a => a.group === group).flatMap(areaPermissions))]
}

/** „Adminpanel“ (oder ein Bereich) führt zur ersten erlaubten Seite, oder null ohne jedes Recht darin (NV-04) */
export function adminHome(perms: readonly PermissionKey[], isSuperuser: boolean, group?: AdminGroupKey): AdminAreaKey | null {
  return adminAreas(perms, isSuperuser, group)[0]?.key ?? null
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
