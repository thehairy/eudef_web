import { describe, expect, it } from 'vitest'
import { dossierAccess } from '../src/dossier.ts'
import {
  ADMIN_AREAS, ADMIN_GROUPS, adminAreas, adminGroupOf, adminGroupPermissions, adminHome, groupPostsByPlace, OE_LEAD_DEFAULT_PERMISSIONS, POSTS_OE_LEAD, POSTS_WITHOUT_PLACE, oeLeadPostName, orgUnitDeleteBlocker, postDeleteBlocker, superuserRemoveBlocker,
} from '../src/organisation.ts'
import { isPermissionKey } from '../src/permissions.ts'

describe('OEs (AD-18, AD-19, MG-17)', () => {
  it('Leiter-Posten folgt dem Namen der OE', () => {
    expect(oeLeadPostName('1. Organisationseinheit')).toBe('Leiter 1. OE')
    expect(oeLeadPostName('Reserve')).toBe('Leiter Reserve')
  })

  it('neue OE-Leitung bekommt Urlaub, Aufnahme und Notizen', () => {
    expect([...OE_LEAD_DEFAULT_PERMISSIONS].sort()).toEqual(['member.onboard', 'person.leave', 'person.notes'])
    for (const k of OE_LEAD_DEFAULT_PERMISSIONS) expect(isPermissionKey(k)).toBe(true)
  })

  it('löschen nur leer, „Ohne Zuordnung“ nie', () => {
    expect(orgUnitDeleteBlocker({ kind: 'oe', memberCount: 0 })).toBeNull()
    expect(orgUnitDeleteBlocker({ kind: 'reserve', memberCount: 0 })).toBeNull()
    expect(orgUnitDeleteBlocker({ kind: 'oe', memberCount: 3 })).toMatch('leere')
    expect(orgUnitDeleteBlocker({ kind: 'unassigned', memberCount: 0 })).toMatch('bleibt')
  })
})

describe('Dienstposten (AD-20)', () => {
  it('löschen nur ohne Inhaber; OE-Leitung nur über die OE', () => {
    expect(postDeleteBlocker({ holderCount: 0, isOeLead: false })).toBeNull()
    expect(postDeleteBlocker({ holderCount: 1, isOeLead: false })).toMatch('ohne Inhaber')
    expect(postDeleteBlocker({ holderCount: 0, isOeLead: true })).toMatch('OEs')
  })
})

describe('Superuser (AD-02)', () => {
  it('niemand entfernt sich selbst, mindestens einer bleibt', () => {
    expect(superuserRemoveBlocker({ superusers: [1, 2], target: 1, actor: 1 })).toMatch('selbst')
    expect(superuserRemoveBlocker({ superusers: [1, 2], target: 2, actor: 1 })).toBeNull()
    expect(superuserRemoveBlocker({ superusers: [2], target: 2, actor: 1 })).toMatch('Mindestens ein Superuser')
    expect(superuserRemoveBlocker({ superusers: [1], target: 3, actor: 1 })).toMatch('kein Superuser')
  })
})

describe('Adminpanel (NV-04, NV-05)', () => {
  it('Rechte nur für Superuser; „Adminpanel“ führt zur ersten erlaubten Seite', () => {
    expect(adminHome(['discord.manage'], false)).toBe('discord')
    expect(adminHome([], true)).toBe('rechte')
    expect(adminHome(['slots.templates'], true)).toBe('slotvorlagen')
    expect(adminHome(['org.edit'], false)).toBe('organisation')
    expect(adminHome(['ranks.edit', 'org.edit'], false)).toBe('organisation')
    expect(adminHome(['person.notes'], false)).toBeNull()
    expect(adminAreas(['org.edit'], false).map(a => a.key)).toEqual(['organisation'])
    expect(adminAreas(['slots.templates'], false).map(a => a.key)).toEqual(['slotvorlagen', 'presets', 'begrenzungen', 'briefing-vorlagen', 'rollen'])
    expect(adminAreas(['teamspeak.manage'], false).map(a => a.key)).toEqual(['teamspeak'])
    // WUN-82: je Verbindung ein eigenes Recht; Skilltree auch mit „Meilensteine vergeben“
    expect(adminAreas(['gameserver.manage'], false).map(a => a.key)).toEqual(['gameserver'])
    expect(adminAreas(['skilltree.manage'], false).map(a => a.key)).toEqual(['skilltree'])
    expect(adminAreas(['training.milestones'], false).map(a => a.key)).toEqual(['skilltree'])
  })

  it('Bereiche: Missionen, Rollen & Bereiche, Personal, Verbindungen, Portal; ein Bereich führt zu seiner ersten erlaubten Seite', () => {
    expect(ADMIN_GROUPS.map(g => g.key)).toEqual(['missionen', 'rollen', 'personal', 'verbindungen', 'portal', 'shop'])
    expect(adminGroupOf('rollen')).toBe('rollen')
    expect(adminHome(['slots.templates'], false, 'rollen')).toBe('rollen')
    expect(adminHome(['discord.manage'], false, 'verbindungen')).toBe('discord')
    expect(adminHome(['gameserver.manage'], false, 'verbindungen')).toBe('gameserver')
    expect(adminHome(['teamspeak.manage'], false, 'verbindungen')).toBe('teamspeak')
    expect(adminHome(['teamspeak.manage'], false, 'portal')).toBeNull()
    expect(adminHome([], true, 'portal')).toBe('rechte')
    expect(adminGroupOf('briefing-vorlagen')).toBe('missionen')
    expect(adminGroupOf('discord')).toBe('verbindungen')
    expect(adminGroupOf('gibtsnicht')).toBeNull()
    expect(adminGroupPermissions('verbindungen')).toEqual(['discord.manage', 'teamspeak.manage', 'gameserver.manage', 'skilltree.manage', 'training.milestones', 'status.manage'])
    expect(adminGroupPermissions('missionen')).toEqual(['slots.templates', 'aar.questions', 'catalog.edit', 'arsenal.view', 'arsenal.edit', 'mission.manage'])
    // jede Seite gehört zu genau einem bekannten Bereich
    for (const a of ADMIN_AREAS) expect(ADMIN_GROUPS.map(g => g.key)).toContain(a.group)
  })
})

describe('Dossier: Reiter und Sichtbarkeit (DO-09, DO-10, DS-09, GR-02)', () => {
  it('ohne Rechte: Übersicht, Einsätze, Feedback, Qualifikationen – keine Akte, keine Notizen, keine Verwaltung', () => {
    const a = dossierAccess([], false)
    expect(a.tabs).toEqual(['ov', 'ops', 'fb', 'qual', 'ausb'])
    expect(a.admin).toBe(false)
    expect(a.see).toMatchObject({ sanctions: false, notes: false, personFeedback: false, feedbackNames: false, absenceReasons: false, leave: false, discord: false })
  })

  it('das eigene Dossier zeigt Feedback, Urlaub, Discord und Abmeldegründe, aber Notizen nur mit Recht', () => {
    const a = dossierAccess([], true)
    expect(a.see).toMatchObject({ personFeedback: true, leave: true, discord: true, absenceReasons: true, notes: false, sanctions: true })
    expect(a.tabs).not.toContain('notes')
    expect(dossierAccess(['person.notes'], true).tabs).toContain('notes')
  })

  it('Verwaltung mit einem Personal-Recht oder einer Sanktionsebene', () => {
    expect(dossierAccess(['person.career'], false).tabs).toContain('adm')
    expect(dossierAccess(['sanc.zgf'], false).admin).toBe(true)
    expect(dossierAccess(['person.notes', 'person.leave', 'member.onboard'], false).admin).toBe(false)
  })

  it('eigene Dienstakte immer lesbar, aber ohne Superuser nicht bearbeitbar', () => {
    const own = dossierAccess([], true)
    expect(own.tabs).toContain('akte')
    expect(own.ownLocked).toBe(true)
    expect(own.can).toMatchObject({ records: false, sanction: false })
  })

  it('fremde Dienstakte nur mit „Sanktionen in Dienstakten einsehen“', () => {
    expect(dossierAccess(['person.sanctions'], false).tabs).toContain('akte')
    expect(dossierAccess(['person.records'], false).tabs).not.toContain('akte')
  })

  it('bei sich selbst keine Akteneinträge und Sanktionen, auch mit Recht', () => {
    const own = dossierAccess(['person.records', 'person.sanction', 'person.career'], true)
    expect(own.can).toMatchObject({ records: false, sanction: false, career: true })
    expect(own.ownLocked).toBe(true)
  })

  it('Superuser dürfen die eigene Dienstakte bearbeiten', () => {
    const own = dossierAccess(['person.records', 'person.sanction'], true, true)
    expect(own.can).toMatchObject({ records: true, sanction: true })
    expect(own).toMatchObject({ self: true, ownLocked: false })
  })

  it('Feedback mit Namen und Abmeldegründe nur mit Recht', () => {
    expect(dossierAccess(['feedback.view'], false).see).toMatchObject({ personFeedback: true, feedbackNames: true })
    expect(dossierAccess(['signup.offConfirm'], false).see.absenceReasons).toBe(true)
  })
})

describe('Dienstposten-Auswahl im Profil nach Bereich', () => {
  const places = {
    departments: [
      { id: 1, kind: 'command' as const, name: 'Führung', code: 'I', staffCode: '', sections: [{ id: 10, name: 'Stab' }] },
      { id: 2, kind: 'staff' as const, name: 'Personal', code: 'B1', staffCode: 'S1', sections: [{ id: 20, name: 'Verwaltung' }, { id: 21, name: 'Leer' }] },
      { id: 3, kind: 'oe' as const, name: 'Züge / OEs', code: '', staffCode: '', sections: [] },
    ],
    slots: [
      { postId: 1, departmentId: 1, sectionId: null },
      { postId: 2, departmentId: null, sectionId: 20 },
      { postId: 3, departmentId: null, sectionId: 20 },
      { postId: 4, departmentId: 2, sectionId: null },
    ],
    oeLeadPostIds: [6, null],
  }
  const posts = [
    { id: 3, name: 'Zeugwart' }, { id: 2, name: 'Archivar' }, { id: 1, name: 'Kompanieführer' },
    { id: 4, name: 'Leiter S1' }, { id: 5, name: 'Pressewart' }, { id: 7, name: 'ausbilder' }, { id: 6, name: 'Leiter 1. OE' },
  ]

  it('gruppiert in Organigramm-Reihenfolge, alphabetisch je Gruppe, Rest zuletzt', () => {
    expect(groupPostsByPlace(posts, places).map(g => [g.label, g.posts.map(p => p.name)])).toEqual([
      ['Führung · Kommandantur', ['Kompanieführer']],
      ['S1 · Leitung', ['Leiter S1']],
      ['S1 · Verwaltung', ['Archivar', 'Zeugwart']],
      [POSTS_OE_LEAD, ['Leiter 1. OE']],
      [POSTS_WITHOUT_PLACE, ['ausbilder', 'Pressewart']],
    ])
  })

  it('ohne Organigramm landet alles in einer Gruppe', () => {
    expect(groupPostsByPlace(posts, { departments: [], slots: [], oeLeadPostIds: [] }).map(g => g.label)).toEqual([POSTS_WITHOUT_PLACE])
  })
})
