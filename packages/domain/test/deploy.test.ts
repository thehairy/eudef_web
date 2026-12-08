import { describe, expect, it } from 'vitest'
import {
  checksState, deployContents, deployDuration, deploysInFlight, deployPullBody, deployPullTitle, deployScene, deploySteps, deployWhen,
  packageSource, parseBuildVersion, sameSha, type DeployFacts,
} from '../src/deploy.ts'

const B = { branch: 'main', liveBranch: 'netcup', packageBranch: 'deploy-netcup' }
const NOW = new Date('2026-12-07T18:50:00Z') // 19:50 in Berlin
const head = 'a91c0d3'.padEnd(40, '1')
const old = '16f3432'.padEnd(40, '2')
const facts = (over: Partial<DeployFacts> = {}): DeployFacts => ({
  running: head, liveHead: head, packageSource: head, packageAt: '2026-12-07T18:30:00Z',
  run: { status: 'completed', conclusion: 'success' }, open: false, waiting: 0, ...over,
})

describe('Entwicklerportal › Deploy', () => {
  it('vergleicht kurze und lange SHAs', () => {
    expect(sameSha(head, 'a91c0d3')).toBe(true)
    expect(sameSha('A91C0D3', head)).toBe(true)
    expect(sameSha(head, old)).toBe(false)
    expect(sameSha('a91c', head)).toBe(false)
    expect(sameSha(null, head)).toBe(false)
  })

  it('liest VERSION und den Paket-Commit', () => {
    expect(parseBuildVersion(`${head} 2026-12-07T18:24:00.000Z\n`)).toEqual({ commit: head, builtAt: '2026-12-07T18:24:00.000Z' })
    expect(parseBuildVersion('unbekannt 2026-12-07T18:24:00Z').commit).toBeNull()
    expect(parseBuildVersion(undefined)).toEqual({ commit: null, builtAt: null })
    expect(packageSource(`Paket aus a91c0d3 (${head} 2026-12-07T18:24:00Z)`)).toBe(head)
    expect(packageSource('Paket aus a91c0d3 (a91c0d3 2026-12-07T18:24:00Z)')).toBe('a91c0d3')
    expect(packageSource('irgendwas')).toBeNull()
  })

  it('fasst Checks zusammen: rot vor läuft', () => {
    expect(checksState([])).toBe('none')
    expect(checksState([{ status: 'completed', conclusion: 'success' }, { status: 'completed', conclusion: 'skipped' }])).toBe('ok')
    expect(checksState([{ status: 'in_progress', conclusion: null }, { status: 'completed', conclusion: 'success' }])).toBe('running')
    expect(checksState([{ status: 'in_progress', conclusion: null }, { status: 'completed', conclusion: 'failure' }])).toBe('failed')
  })

  it('erkennt die Lage', () => {
    expect(deployScene(facts(), NOW)).toBe('clean')
    expect(deployScene(facts({ waiting: 3 }), NOW)).toBe('waiting')
    expect(deployScene(facts({ waiting: 3, open: true }), NOW)).toBe('pr')
    expect(deployScene(facts({ running: null }), NOW)).toBe('unknown')
    // netcup ist weiter als das laufende Portal
    expect(deployScene(facts({ running: old, run: { status: 'in_progress', conclusion: null } }), NOW)).toBe('building')
    expect(deployScene(facts({ running: old, run: null }), NOW)).toBe('building')
    expect(deployScene(facts({ running: old, run: { status: 'completed', conclusion: 'failure' } }), NOW)).toBe('failed')
    expect(deployScene(facts({ running: old, packageSource: old }), NOW)).toBe('building')
    expect(deployScene(facts({ running: old, packageAt: '2026-12-07T18:40:00Z' }), NOW)).toBe('pulling')
    expect(deployScene(facts({ running: old, packageAt: '2026-12-07T18:25:00Z' }), NOW)).toBe('stuck')
  })

  it('beschreibt die Schritte', () => {
    const data = {
      liveNumber: 158, waiting: 3, open: null, lastDeploy: { number: 158, mergedAt: '2026-12-07T18:29:00Z' },
      run: { status: 'completed', conclusion: 'success', startedAt: '2026-12-07T18:29:30Z', updatedAt: '2026-12-07T18:32:08Z' },
      packageAt: '2026-12-07T18:32:00Z', startedAt: '2026-12-07T18:33:00Z', migrateMs: 1200,
    }
    const waiting = deploySteps('waiting', data, B, NOW)
    expect(waiting.map(s => s.state)).toEqual(['ok', 'idle', 'idle', 'idle', 'ok'])
    expect(waiting[0]!.text).toBe('3 PRs seit #158')
    expect(waiting[4]!.text).toBe('#158 läuft seit 19:33')
    expect(waiting[1]!.label).toBe('Deploy-PR main → netcup')

    const pr = deploySteps('pr', { ...data, open: { number: 162, checks: 'running', mergeable: null } }, B, NOW)
    expect(pr[1]).toMatchObject({ state: 'run', text: '#162 offen · Checks laufen' })

    const stuck = deploySteps('stuck', { ...data, lastDeploy: { number: 162, mergedAt: '2026-12-07T18:21:00Z' }, packageAt: '2026-12-07T18:24:00Z' }, B, NOW)
    expect(stuck.map(s => s.state)).toEqual(['ok', 'ok', 'ok', 'err', 'idle'])
    expect(stuck[1]!.text).toBe('#162 gemergt 19:21')
    expect(stuck[2]!.text).toBe('gebaut 19:32 · 2:38 min')
    expect(stuck[3]!.text).toBe('seit 26 min nicht geholt')
    expect(stuck[4]!.text).toBe('läuft noch #158')

    const clean = deploySteps('clean', { ...data, waiting: 0 }, B, NOW)
    expect(clean.every(s => s.state === 'ok')).toBe(true)
    expect(clean[4]!.text).toBe('läuft seit 19:33 · Migrationen 1 s')
  })

  it('formatiert Zeiten und Dauern', () => {
    expect(deployWhen('2026-12-06T18:33:00Z', NOW)).toBe('06.12. 19:33')
    expect(deployDuration(900)).toBe('0,9 s')
    expect(deployDuration(158_000)).toBe('2:38 min')
    expect(deployDuration(65 * 60_000)).toBe('1 h 05 min')
    expect(deployDuration(51 * 3_600_000)).toBe('2 T 3 h')
    expect(deployDuration(null)).toBe('–')
  })

  it('ordnet PRs ihrem Deploy zu', () => {
    const deploys = [{ number: 162, mergedAt: '2026-12-07T19:00:00Z' }, { number: 158, mergedAt: '2026-12-07T18:00:00Z' }, { number: 150, mergedAt: '2026-12-07T10:00:00Z' }]
    const pulls = [
      { number: 161, mergedAt: '2026-12-07T18:30:00Z' }, { number: 160, mergedAt: '2026-12-07T18:59:00Z' },
      { number: 157, mergedAt: '2026-12-07T17:00:00Z' }, { number: 149, mergedAt: '2026-12-07T09:00:00Z' },
      { number: 163, mergedAt: '2026-12-07T19:30:00Z' },
    ]
    const c = deployContents(deploys, pulls, false)
    expect(c.get(162)).toEqual([160, 161])
    expect(c.get(158)).toEqual([157])
    expect(c.has(150)).toBe(false)
    expect(deployContents(deploys, pulls, true).get(150)).toEqual([149])
  })

  it('baut Titel und Beschreibung des Deploy-PRs', () => {
    expect(deployPullTitle([161, 160, 159])).toBe('Deploy: #161, #160, #159')
    expect(deployPullTitle([9, 8, 7, 6, 5, 4, 3])).toBe('Deploy: #9, #8, #7, #6, #5 … (7 PRs)')
    const body = deployPullBody(B, [{ number: 161, title: 'Zeitstaffel', migrations: ['0049_aar_staffel'] }, { number: 160, title: 'Funkzettel', migrations: [] }])
    expect(body).toContain('main → netcup')
    expect(body).toContain('- #161 Zeitstaffel (Migration 0049_aar_staffel)')
    expect(body).toContain('Migrationen: 0049_aar_staffel')
    expect(body).not.toContain('Tickets:')
    const withTickets = deployPullBody(B, [{ number: 160, title: 'Funkzettel', migrations: [] }], [{ key: 'BUG-3', mode: 'close' }, { key: 'WUN-5', mode: 'close' }, { key: 'FED-2', mode: 'work' }])
    expect(withTickets).toContain('Tickets: schließt BUG-3, WUN-5 · bearbeitet FED-2')
  })

  it('findet Deploys, die gemergt, aber noch nicht live sind', () => {
    const h = (n: number, current = false) => ({ number: n, current })
    expect(deploysInFlight([h(12), h(11), h(10, true), h(9)], 'pulling').map(d => d.number)).toEqual([12, 11])
    expect(deploysInFlight([h(10, true), h(9)], 'clean')).toEqual([])
    expect(deploysInFlight([h(12), h(11)], 'building').map(d => d.number)).toEqual([12])
    expect(deploysInFlight([h(12), h(11)], 'unknown')).toEqual([])
    expect(deploysInFlight([], 'stuck')).toEqual([])
  })
})
