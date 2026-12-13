import { describe, expect, it } from 'vitest'
import {
  FEATURE_API, FEATURE_FLAGS, featureForPath, isPermanentFeature, featureCleanupDue, featureFeedbackBody, featureFeedbackTitle, featureFlagDef, featureFlagProblems, isBetaStage, isFeatureKey,
  resolveFeatureStages, stageAllows, viewerFeatures, type FeatureFlagDef,
} from '../src/feature-flags.ts'

const member = { isSuperuser: false, isTester: false }
const tester = { isSuperuser: false, isTester: true }
const su = { isSuperuser: true, isTester: false }
const def = (over: Partial<FeatureFlagDef> = {}): FeatureFlagDef => ({ key: 'muster.probe', title: 'Muster', description: 'Probe', area: 'Muster', defaultStage: 'off', ...over })

describe('Feature-Schalter', () => {
  it('Verzeichnis im Code ist in Ordnung', () => {
    expect(featureFlagProblems(FEATURE_FLAGS)).toEqual([])
    expect(FEATURE_FLAGS.length).toBeGreaterThan(0)
    expect(isFeatureKey('dashboard.tickets')).toBe(true)
    expect(isFeatureKey('gibt.es-nicht')).toBe(false)
    expect(featureFlagDef('dashboard.tickets')?.defaultStage).toBe('off')
  })

  it('findet Fehler im Verzeichnis', () => {
    expect(featureFlagProblems([def({ key: 'ohnepunkt' })])[0]).toMatch(/bereich\.name/)
    expect(featureFlagProblems([def({ key: 'Gross.Klein' })])).toHaveLength(1)
    expect(featureFlagProblems([def(), def()])).toEqual(['muster.probe: Schlüssel doppelt'])
    expect(featureFlagProblems([def({ title: ' ' })])).toHaveLength(1)
    expect(featureFlagProblems([def({ description: '' })])).toHaveLength(1)
    expect(featureFlagProblems([def({ defaultStage: 'bald' as never })])).toEqual(['muster.probe: unbekannte Standardstufe'])
    expect(featureFlagProblems([def({ pr: 0 })])).toHaveLength(1)
    expect(featureFlagProblems([def({ pr: 166 })])).toEqual([])
  })

  it('Stufe je Betrachter', () => {
    expect(stageAllows('off', su)).toBe(false)
    expect(stageAllows('su', su)).toBe(true)
    expect(stageAllows('su', tester)).toBe(false)
    expect(stageAllows('test', tester)).toBe(true)
    expect(stageAllows('test', su)).toBe(true)
    expect(stageAllows('test', member)).toBe(false)
    expect(stageAllows('all', member)).toBe(true)
    expect(stageAllows('all', null)).toBe(false)
  })

  it('Datenbank: unbekannte Schlüssel und Stufen zählen nicht, fehlende haben die Standardstufe', () => {
    const defs = [{ key: 'a.eins', defaultStage: 'off' }, { key: 'b.zwei', defaultStage: 'all' }, { key: 'c.drei', defaultStage: 'su' }] as const
    const stages = resolveFeatureStages(defs, [
      { key: 'a.eins', stage: 'test' },
      { key: 'alt.ausgebaut', stage: 'all' },
      { key: 'c.drei', stage: 'kaputt' },
    ])
    expect(stages).toEqual({ 'a.eins': 'test', 'b.zwei': 'all', 'c.drei': 'su' })
  })

  it('Liste für den Browser mit BETA nur in Erprobung', () => {
    const stages = { 'a.eins': 'test', 'b.zwei': 'all', 'c.drei': 'su', 'd.vier': 'off' } as const
    expect(viewerFeatures(stages, tester)).toEqual({ on: ['a.eins', 'b.zwei'], beta: ['a.eins'] })
    expect(viewerFeatures(stages, su)).toEqual({ on: ['a.eins', 'b.zwei', 'c.drei'], beta: ['a.eins', 'c.drei'] })
    expect(viewerFeatures(stages, member)).toEqual({ on: ['b.zwei'], beta: [] })
    expect(viewerFeatures(stages, null)).toEqual({ on: [], beta: [] })
    expect(isBetaStage('all')).toBe(false)
  })

  it('schlägt Ausbauen nach 14 Tagen für alle ohne offene Rückmeldung vor', () => {
    const now = new Date('2026-12-21T12:00:00Z')
    expect(featureCleanupDue('all', '2026-12-07T12:00:00Z', 0, now)).toBe(true)
    expect(featureCleanupDue('all', '2026-12-07T12:00:01Z', 0, now)).toBe(false)
    expect(featureCleanupDue('all', new Date('2026-11-01T00:00:00Z'), 1, now)).toBe(false)
    expect(featureCleanupDue('test', '2026-11-01T00:00:00Z', 0, now)).toBe(false)
    expect(featureCleanupDue('all', null, 0, now)).toBe(false)
  })

  it('Rückmeldung wird ein FED-Ticket mit Bezug auf den Schalter', () => {
    expect(featureFeedbackTitle({ title: 'Dashboard: Meine Tickets' }, '  Karte zu groß ')).toBe('Beta Dashboard: Meine Tickets: Karte zu groß')
    expect(featureFeedbackTitle({ title: 'x'.repeat(150) }, 'y'.repeat(50))).toHaveLength(160)
    expect(featureFeedbackBody({ key: 'dashboard.tickets' }, 'test', 'Passt.')).toContain('Feature-Schalter dashboard.tickets (Stufe Tester)')
  })

  it('API-Pfade hinter Schaltern (ohne Adminpanel, Vorschau des Jahresrückblicks frei)', () => {
    expect(featureForPath('/api/missions/12/bingo')).toBe('missions.bingo')
    expect(featureForPath('/api/bingo/me')).toBe('missions.bingo')
    expect(featureForPath('/api/clan-wishes')).toBe('portal.wunschwand')
    expect(featureForPath('/api/clan-wishes/12')).toBe('portal.wunschwand')
    expect(featureForPath('/api/admin/clan-wishes')).toBeNull()
    expect(featureForPath('/api/admin/bingo')).toBeNull()
    expect(featureForPath('/api/missions/12/gallery?x=1')).toBe('missions.gallery')
    expect(featureForPath('/api/gallery/5')).toBe('missions.gallery')
    expect(featureForPath('/api/gallery/5/thumb')).toBeNull()
    expect(featureForPath('/api/year-review')).toBe('portal.year-review')
    expect(featureForPath('/api/year-review?preview=1')).toBeNull()
    expect(featureForPath('/api/year-review?preview=10')).toBe('portal.year-review')
    expect(featureForPath('/api/dashboard/recap')).toBe('dashboard.recap')
    expect(featureForPath('/api/dashboard')).toBeNull()
    expect(featureForPath('/api/missions/3/map-preview')).toBe('briefing.tacmap')
    expect(featureForPath('/api/push/subscribe')).toBe('account.push')
    expect(featureForPath('/api/push/unsubscribe')).toBeNull()
    for (const a of FEATURE_API) expect(isFeatureKey(a.key)).toBe(true)
    expect(isPermanentFeature('missions.bingo')).toBe(true)
    expect(isPermanentFeature('dashboard.tickets')).toBe(false)
  })
})
