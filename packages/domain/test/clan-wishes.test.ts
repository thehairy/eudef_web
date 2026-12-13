import { describe, expect, it } from 'vitest'
import {
  CLAN_WISH_DEFAULTS, clanWishAuthorLabel, clanWishEditable, clanWishFilterOf, clanWishNotice, clanWishRecipients, clanWishTextError,
  clanWishTopicId, normalizeClanWishSettings, sortClanWishes,
} from '../src/index.ts'

describe('Wunschwand: Einstellungen', () => {
  it('fällt ohne Angaben auf den Standard', () => {
    expect(normalizeClanWishSettings(null)).toEqual(CLAN_WISH_DEFAULTS)
    expect(normalizeClanWishSettings({ perDay: 999 }).perDay).toBe(50)
    expect(normalizeClanWishSettings({ perDay: 0 }).perDay).toBe(1)
  })

  it('säubert Themen: leere fallen weg, doppelte Kennungen bekommen eine neue', () => {
    const st = normalizeClanWishSettings({ topics: [{ id: 'a', name: 'Alpha' }, { id: 'a', name: 'Alpha 2' }, { id: 'x', name: '  ' }, { name: 'Über Mods' }] })
    expect(st.topics).toEqual([{ id: 'a', name: 'Alpha' }, { id: 'alpha-2', name: 'Alpha 2' }, { id: 'ueber-mods', name: 'Über Mods' }])
    expect(normalizeClanWishSettings({ topics: [] }).topics).toEqual([])
  })

  it('macht Kennungen aus Namen eindeutig', () => {
    expect(clanWishTopicId('Server & Mods')).toBe('server-mods')
    expect(clanWishTopicId('Server & Mods', ['server-mods'])).toBe('server-mods-2')
  })
})

describe('Wunschwand: Regeln', () => {
  it('prüft die Textlänge', () => {
    expect(clanWishTextError('kurz')).toMatch(/mindestens 10/)
    expect(clanWishTextError('Mehr Nachtmissionen bitte')).toBeNull()
    expect(clanWishTextError('x'.repeat(501))).toMatch(/Höchstens 500/)
  })

  it('zeigt anonyme Wünsche nur Verwaltenden mit Namen', () => {
    expect(clanWishAuthorLabel({ anonymous: true, authorName: 'Muster' }, false)).toBe('Anonym')
    expect(clanWishAuthorLabel({ anonymous: true, authorName: 'Muster' }, true)).toBe('Muster')
    expect(clanWishAuthorLabel({ anonymous: false, authorName: null }, true)).toBe('Ehemaliges Mitglied')
  })

  it('eigene Wünsche sind nur bearbeitbar, solange nichts passiert ist', () => {
    expect(clanWishEditable({ status: 'new', answeredAt: null, hidden: false })).toBe(true)
    expect(clanWishEditable({ status: 'talk', answeredAt: null, hidden: false })).toBe(false)
    expect(clanWishEditable({ status: 'new', answeredAt: new Date(), hidden: false })).toBe(false)
  })

  it('ordnet Stände den Reitern zu', () => {
    expect(clanWishFilterOf('new')).toBe('open')
    expect(clanWishFilterOf('plan')).toBe('plan')
    expect(clanWishFilterOf('ticket')).toBe('closed')
    expect(clanWishFilterOf('merged')).toBe('closed')
  })

  it('benachrichtigt Unterstützer nur bei einem Abschluss, nie die handelnde Person', () => {
    expect(clanWishRecipients({ authorId: 1, voterIds: [2, 3], status: 'talk', actorId: 9 })).toEqual([1])
    expect(clanWishRecipients({ authorId: 1, voterIds: [2, 3, 1], status: 'done', actorId: 3 })).toEqual([1, 2])
    expect(clanWishRecipients({ authorId: null, voterIds: [2], status: 'no', actorId: 9 })).toEqual([2])
  })

  it('baut den Text der Glocke', () => {
    const n = clanWishNotice({ status: 'plan', statusChanged: true, answer: 'Ab Januar.', answerChanged: true, text: 'Mehr Nachtmissionen', own: true })
    expect(n.title).toBe('Dein Wunsch: Geplant')
    expect(n.body).toContain('Antwort der Leitung: Ab Januar.')
    expect(clanWishNotice({ status: 'plan', statusChanged: false, answer: 'x', answerChanged: true, text: 't', own: false }).title).toBe('Ein Wunsch, den du unterstützt: neue Antwort')
  })

  it('sortiert nach +1, bei Gleichstand der neuere zuerst', () => {
    const list = [
      { id: 1, votes: 2, createdAt: new Date('2026-12-01') },
      { id: 2, votes: 5, createdAt: new Date('2026-11-01') },
      { id: 3, votes: 2, createdAt: new Date('2026-12-05') },
    ]
    expect(sortClanWishes(list, 'top').map(x => x.id)).toEqual([2, 3, 1])
    expect(sortClanWishes(list, 'new').map(x => x.id)).toEqual([3, 1, 2])
  })
})
