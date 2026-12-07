import { describe, expect, it } from 'vitest'
import {
  fitSize, galleryVisibleTo, galleryWeek, isoWeekNo, normalizeGallerySettings, statusAfterReport, uploadWindow, voteEligible, weekWinner,
} from '../src/gallery.ts'

const at = (iso: string) => new Date(iso)

describe('Galerie: Woche und Abstimmung', () => {
  it('Woche beginnt Montag in Berlin, Sonntag 23:59 gehört noch dazu', () => {
    expect(galleryWeek(at('2026-12-07T10:00:00Z'))).toBe('2026-12-07') // Montag
    expect(galleryWeek(at('2026-12-13T22:59:00Z'))).toBe('2026-12-07') // So 23:59 Berlin
    expect(galleryWeek(at('2026-12-13T23:00:00Z'))).toBe('2026-12-14') // Mo 00:00 Berlin
    expect(isoWeekNo('2026-12-07')).toBe(50)
    expect(isoWeekNo('2026-12-28')).toBe(53)
    expect(isoWeekNo('2027-01-04')).toBe(1)
  })

  it('wählbar: Upload dieser und der Vorwoche', () => {
    expect(voteEligible(at('2026-12-08T20:00:00Z'), '2026-12-07')).toBe(true)
    expect(voteEligible(at('2026-12-03T20:00:00Z'), '2026-12-07')).toBe(true)
    expect(voteEligible(at('2026-11-29T20:00:00Z'), '2026-12-07')).toBe(false)
  })

  it('Bild der Woche: meiste Stimmen, bei Gleichstand das frühere', () => {
    const a = { imageId: 1, votes: 3, createdAt: at('2026-12-05T20:00:00Z') }
    const b = { imageId: 2, votes: 3, createdAt: at('2026-12-04T20:00:00Z') }
    const c = { imageId: 3, votes: 2, createdAt: at('2026-12-01T20:00:00Z') }
    expect(weekWinner([a, b, c])?.imageId).toBe(2)
    expect(weekWinner([c, { ...a, votes: 4 }])?.imageId).toBe(1)
    expect(weekWinner([{ ...a, votes: 0 }])).toBeNull()
    expect(weekWinner([])).toBeNull()
  })
})

describe('Galerie: Zeitfenster, Sichtbarkeit, Meldungen', () => {
  const m = { status: 'published', startsAt: at('2026-12-05T19:00:00Z'), endsAt: at('2026-12-05T22:00:00Z'), aarAt: null }
  it('ab Missionsbeginn offen, bis n Tage nach dem AAR', () => {
    expect(uploadWindow(m, { uploadDays: 14 }, at('2026-12-05T18:59:00Z'))).toMatchObject({ visible: false, open: false })
    expect(uploadWindow(m, { uploadDays: 14 }, at('2026-12-05T19:30:00Z'))).toMatchObject({ visible: true, open: true, until: null })
    const ended = { ...m, status: 'ended', aarAt: at('2026-12-06T10:00:00Z') }
    expect(uploadWindow(ended, { uploadDays: 14 }, at('2026-12-20T09:59:00Z')).open).toBe(true)
    expect(uploadWindow(ended, { uploadDays: 14 }, at('2026-12-20T10:01:00Z'))).toMatchObject({ visible: true, open: false })
    expect(uploadWindow({ ...m, status: 'cancelled' }, { uploadDays: 14 }, at('2026-12-06T10:00:00Z')).visible).toBe(false)
    expect(uploadWindow({ ...m, status: 'draft' }, { uploadDays: 14 }, at('2026-12-06T10:00:00Z')).visible).toBe(false)
  })

  it('ausgeblendet nur für Moderation und Uploader, Papierkorb für niemanden in der Galerie', () => {
    expect(galleryVisibleTo('visible', { isModerator: false, isUploader: false })).toBe(true)
    expect(galleryVisibleTo('hidden', { isModerator: false, isUploader: false })).toBe(false)
    expect(galleryVisibleTo('hidden', { isModerator: false, isUploader: true })).toBe(true)
    expect(galleryVisibleTo('hidden', { isModerator: true, isUploader: false })).toBe(true)
    expect(galleryVisibleTo('deleted', { isModerator: true, isUploader: true })).toBe(false)
  })

  it('ab der Schwelle ausgeblendet, freigegebene bleiben sichtbar bis zur nächsten Meldung über der Schwelle', () => {
    expect(statusAfterReport('visible', 1, 2)).toBe('visible')
    expect(statusAfterReport('visible', 2, 2)).toBe('hidden')
    expect(statusAfterReport('hidden', 3, 2)).toBe('hidden')
    expect(statusAfterReport('deleted', 5, 2)).toBe('deleted')
  })
})

describe('Galerie: Einstellungen und Verkleinern', () => {
  it('Standard und Grenzen', () => {
    expect(normalizeGallerySettings(null)).toEqual({ uploadDays: 14, maxPerMission: 10, maxInputMb: 15, hideAt: 2, trashDays: 7, voting: true, publicWeekly: 'off' })
    expect(normalizeGallerySettings({ uploadDays: 999, hideAt: 0, publicWeekly: 'x', voting: false })).toMatchObject({ uploadDays: 90, hideAt: 1, publicWeekly: 'off', voting: false })
    expect(normalizeGallerySettings({ publicWeekly: 'named' }).publicWeekly).toBe('named')
  })

  it('lange Seite begrenzen, nie vergrößern', () => {
    expect(fitSize(4032, 2268, 2560)).toEqual({ width: 2560, height: 1440 })
    expect(fitSize(1080, 1920, 480)).toEqual({ width: 270, height: 480 })
    expect(fitSize(800, 600, 2560)).toEqual({ width: 800, height: 600 })
  })
})
