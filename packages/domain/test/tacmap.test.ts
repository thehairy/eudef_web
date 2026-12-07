import { describe, expect, it } from 'vitest'
import { normalizeBriefing } from '../src/missions/briefing.ts'
import {
  briefingMapErrors, mapForViewer, mapPhaseChips, normalizeBriefingMap, normalizeMapPhase, parsePlanopsLink,
  planopsEditUrl, planopsEmbedUrl, planopsPreviewUrl, planopsViewUrl,
} from '../src/missions/tacmap.ts'

/* Erfundene Karte und erfundener Token */
const VIEW = 'https://maps.plan-ops.fr/ViewMap/4711?t=abcDEF123_-x'
const EDIT = 'https://maps.plan-ops.fr/EditMap/4711?t=zzzWRITE999'

describe('PLANOPS-Links', () => {
  it('liest Ansichts-Adressen in allen Formen, auch ohne https', () => {
    for (const u of [VIEW, `${VIEW}&view=abc`, 'maps.plan-ops.fr/ViewMap/4711?t=abcDEF123_-x', 'https://maps.plan-ops.fr/ViewMap/4711/LiveFullScreen?t=abcDEF123_-x', 'https://maps.plan-ops.fr/ViewMap/4711/Preview/512?t=abcDEF123_-x&phase=2', '  https://MAPS.plan-ops.fr/viewmap/4711/?t=abcDEF123_-x  ']) {
      expect(parsePlanopsLink(u), u).toEqual({ id: 4711, token: 'abcDEF123_-x' })
    }
  })

  it('lehnt fremde Seiten, fehlenden Token und Bearbeiten-Links als Ansicht ab', () => {
    expect(parsePlanopsLink('https://evil.example/ViewMap/4711?t=abcDEF123')).toBeNull()
    expect(parsePlanopsLink('https://maps.plan-ops.fr/ViewMap/4711')).toBeNull()
    expect(parsePlanopsLink('https://maps.plan-ops.fr/ViewMap/4711?t=a b')).toBeNull()
    expect(parsePlanopsLink(EDIT)).toBeNull()
    expect(parsePlanopsLink(EDIT, 'edit')).toEqual({ id: 4711, token: 'zzzWRITE999' })
    expect(parsePlanopsLink('kein link')).toBeNull()
  })

  it('baut Ansicht, Einbettung, Vorschau und Bearbeiten', () => {
    const r = { id: 4711, token: 'abcDEF123_-x' }
    expect(planopsViewUrl(r)).toBe(VIEW)
    expect(planopsEmbedUrl(r)).toBe('https://maps.plan-ops.fr/ViewMap/4711/LiveFullScreen?t=abcDEF123_-x')
    expect(planopsEmbedUrl(r, 0)).toBe('https://maps.plan-ops.fr/ViewMap/4711/FullScreen?t=abcDEF123_-x&phase=0')
    expect(planopsPreviewUrl(r)).toBe('https://maps.plan-ops.fr/ViewMap/4711/Preview/1024?t=abcDEF123_-x')
    expect(planopsPreviewUrl(r, 512, 3)).toBe('https://maps.plan-ops.fr/ViewMap/4711/Preview/512?t=abcDEF123_-x&phase=3')
    expect(planopsEditUrl({ id: 4711, token: 'zzzWRITE999' })).toBe(EDIT)
  })
})

describe('Lagekarte im Briefing', () => {
  it('bereinigt Links und lässt Ungültiges weg', () => {
    expect(normalizeBriefingMap({ view: `${VIEW}&view=x`, edit: EDIT, guest: true })).toEqual({ view: VIEW, edit: EDIT, guest: true })
    expect(normalizeBriefingMap({ view: VIEW, edit: 'quatsch', guest: 'ja' })).toEqual({ view: VIEW })
    expect(normalizeBriefingMap({ view: '' })).toBeUndefined()
    expect(normalizeBriefingMap('x')).toBeUndefined()
  })

  it('meldet verständliche Fehler', () => {
    expect(briefingMapErrors({ view: VIEW, edit: EDIT })).toEqual([])
    expect(briefingMapErrors({ view: '', edit: '' })).toEqual([])
    expect(briefingMapErrors(undefined)).toEqual([])
    expect(briefingMapErrors({ view: EDIT })[0]).toContain('Bearbeiten-Link')
    expect(briefingMapErrors({ view: 'https://example.org' })[0]).toContain('nicht erkannt')
    expect(briefingMapErrors({ view: '', edit: EDIT })).toEqual(['Lagekarte: Ohne Nur-lesen-Link sehen Mitglieder die Karte nicht.'])
    expect(briefingMapErrors({ view: VIEW, edit: 'https://maps.plan-ops.fr/EditMap/1?t=zzzWRITE999' })[0]).toContain('verschiedenen Karten')
  })

  it('zeigt den Bearbeiten-Link nur, wer bearbeiten darf', () => {
    const m = { view: VIEW, edit: EDIT }
    expect(mapForViewer(m, true)).toEqual(m)
    expect(mapForViewer(m, false)).toEqual({ view: VIEW })
    expect(mapForViewer(undefined, false)).toBeUndefined()
  })

  it('übernimmt PLANOPS-Phasen in die Phasen und baut Umschalter', () => {
    expect(normalizeMapPhase('2')).toBe(2)
    expect(normalizeMapPhase(0)).toBe(0)
    expect(normalizeMapPhase('')).toBeNull()
    expect(normalizeMapPhase(-1)).toBeNull()
    expect(normalizeMapPhase(1.5)).toBeNull()
    const b = normalizeBriefing({ phasen: [{ name: 'Verlegen', trigger: '', text: '', mapPhase: '0' }, { name: '', trigger: '', text: 'x', mapPhase: 'a' }, { name: '', trigger: '', text: '', mapPhase: 2 }], map: { view: VIEW } })
    expect(b.phasen).toEqual([{ name: 'Verlegen', trigger: '', text: '', mapPhase: 0 }, { name: '', trigger: '', text: 'x' }, { name: '', trigger: '', text: '', mapPhase: 2 }])
    expect(b.map).toEqual({ view: VIEW })
    expect(mapPhaseChips(b.phasen!)).toEqual([{ label: 'Gesamt', phase: null }, { label: 'Verlegen', phase: 0 }, { label: 'Phase 3', phase: 2 }])
  })
})
