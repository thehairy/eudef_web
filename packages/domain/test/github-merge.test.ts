import { describe, expect, it } from 'vitest'
import { type MergeMember, mergePlan, mergeRunText } from '../src/github-merge.ts'

const m = (number: number, over: Partial<MergeMember> = {}): MergeMember => ({ number, state: 'open', draft: false, mergeable: true, checks: 'ok', ...over })
const pull = (number: number, over: Partial<MergeMember> = {}, base = 'main') => ({ ...m(number, over), base })

describe('Entwicklerportal › PR mergen', () => {
  it('einzelner PR in den Entwicklungszweig', () => {
    expect(mergePlan({ pull: pull(5), branch: 'main', stack: null, hasToken: true })).toEqual({ numbers: [5], blockers: [], warnings: [] })
  })

  it('Deploy-PR oder fremder Zweig geht nicht', () => {
    const p = mergePlan({ pull: pull(9, {}, 'netcup'), branch: 'main', stack: null, hasToken: true })
    expect(p.blockers[0]).toContain('02 Deploy')
  })

  it('Stack: der oberste nimmt alle offenen darunter mit, gemergte zählen nicht', () => {
    const stack = { base: 'main', members: [m(1, { state: 'merged' }), m(2), m(3), m(4)] }
    expect(mergePlan({ pull: pull(3, {}, 'feature-2'), branch: 'main', stack, hasToken: true }).numbers).toEqual([2, 3])
    expect(mergePlan({ pull: pull(4, {}, 'feature-3'), branch: 'main', stack, hasToken: true }).numbers).toEqual([2, 3, 4])
  })

  it('Entwurf, Konflikt oder Lücke darunter sperren den ganzen Stack', () => {
    const stack = { base: 'main', members: [m(2, { draft: true }), m(3, { mergeable: false }), m(4)] }
    const p = mergePlan({ pull: pull(4, {}, 'x'), branch: 'main', stack, hasToken: true })
    expect(p.blockers.join(' ')).toContain('#2 ist noch Entwurf')
    expect(p.blockers.join(' ')).toContain('Konflikt bei #3')
    const gap = mergePlan({ pull: pull(4, {}, 'x'), branch: 'main', stack: { base: 'main', members: [m(2, { state: 'closed' }), m(4)] }, hasToken: true })
    expect(gap.blockers[0]).toContain('#2 geschlossen')
  })

  it('rote oder laufende Checks nur als Warnung (Trotzdem mergen)', () => {
    const stack = { base: 'main', members: [m(2, { checks: 'failed' }), m(3, { checks: 'running' })] }
    const p = mergePlan({ pull: pull(3, { checks: 'running' }, 'x'), branch: 'main', stack, hasToken: true })
    expect(p.blockers).toEqual([])
    expect(p.warnings).toEqual(['Checks rot bei #2.', 'Checks laufen noch bei #3.'])
  })

  it('ohne Token, gemergt, geschlossen, Stack auf anderem Zweig', () => {
    expect(mergePlan({ pull: pull(5), branch: 'main', stack: null, hasToken: false }).blockers[0]).toContain('Token')
    expect(mergePlan({ pull: pull(5, { state: 'merged' }), branch: 'main', stack: null, hasToken: true }).numbers).toEqual([])
    expect(mergePlan({ pull: pull(5, { state: 'closed' }), branch: 'main', stack: null, hasToken: true }).blockers).toEqual(['Der PR ist geschlossen.'])
    expect(mergePlan({ pull: pull(5), branch: 'main', stack: { base: 'dev', members: [m(5)] }, hasToken: true }).blockers[0]).toContain('zielt auf dev')
  })

  it('Ergebnis in Worten', () => {
    expect(mergeRunText('merged', 3, null)).toBe('Die 3 PRs sind gemergt.')
    expect(mergeRunText('failed', 1, 'Repository rule violations found')).toBe('GitHub hat nicht gemergt: Repository rule violations found')
  })
})
