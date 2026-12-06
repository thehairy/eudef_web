import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { clearGithubCache, type GithubConfig, loadCommitPage, mentionedPrs, parseCommitMessage } from '../../server/lib/github.ts'

const cfg: GithubConfig = { repo: 'muster/portal', token: '', branch: 'main', liveBranch: 'live', apiBase: 'https://gh.test' }

function commit(sha: string, message: string, date = '2026-12-06T10:00:00Z') {
  return { sha, html_url: `https://github.com/muster/portal/commit/${sha}`, commit: { message, author: { name: 'Muster', date }, committer: { date } }, author: { login: 'muster' } }
}

function json(body: unknown, init: ResponseInit = {}) {
  return new Response(JSON.stringify(body), { status: 200, ...init, headers: { 'Content-Type': 'application/json', ...init.headers } })
}

beforeEach(() => clearGithubCache())
afterEach(() => vi.unstubAllGlobals())

describe('Commit-Nachrichten', () => {
  it('trennt Squash-Titel, PR-Nummer und Text, ohne Trailer', () => {
    const r = parseCommitMessage('Slots: neue Regel (#48)\n\nErklärung Zeile 1.\nZeile 2.\n\n\nClaude-Session: https://claude.ai/code/session_x\n\nCo-authored-by: Probe <p@example.test>')
    expect(r).toEqual({ title: 'Slots: neue Regel', body: 'Erklärung Zeile 1.\nZeile 2.', pr: 48 })
  })

  it('liest Merge-Commits von Pull Requests', () => {
    expect(parseCommitMessage('Merge pull request #12 from muster/zweig\n\nModset überarbeiten')).toEqual({ title: 'Modset überarbeiten', body: '', pr: 12 })
  })

  it('ohne PR bleibt der Titel', () => {
    expect(parseCommitMessage('Tippfehler')).toEqual({ title: 'Tippfehler', body: '', pr: null })
  })
})

describe('Commits laden', () => {
  it('markiert, was dem ausgerollten Zweig fehlt, und hält 10 Minuten vor', async () => {
    const fn = vi.fn(async (url: string) => {
      if (url.includes('/compare/live...main')) return json({ commits: [commit('b'.repeat(40), 'Neu (#2)')] })
      if (url.includes('sha=live')) return json([commit('e'.repeat(40), 'Anderes (#9)')])
      return json([commit('b'.repeat(40), 'Neu (#2)'), commit('a'.repeat(40), 'Alt (#1)')], { headers: { link: '<https://gh.test/x?page=2>; rel="next"' } })
    })
    vi.stubGlobal('fetch', fn)
    const page = await loadCommitPage(cfg, 1, 1_000)
    expect(page.commits.map(c => [c.title, c.pr, c.live])).toEqual([['Neu', 2, false], ['Alt', 1, true]])
    expect(page.pendingCount).toBe(1)
    expect(page.hasMore).toBe(true)
    expect(page.commits[0]!.prUrl).toBe('https://github.com/muster/portal/pull/2')
    expect(String(fn.mock.calls[0]![0])).toBe('https://gh.test/repos/muster/portal/commits?sha=main&per_page=30&page=1')

    await loadCommitPage(cfg, 1, 1_000 + 5 * 60_000)
    expect(fn).toHaveBeenCalledTimes(3)
  })

  it('per Squash übernommene PRs gelten als live (main → netcup)', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url.includes('/compare/')) return json({ commits: [commit('f'.repeat(40), 'Techcheck (#50)'), commit('9'.repeat(40), 'Ohne PR')] })
      if (url.includes('sha=live')) return json([commit('8'.repeat(40), 'Techcheck (#50) (#53)'), commit('7'.repeat(40), 'Sammel (#60)\n\n* Kachel (#51)')])
      return json([commit('f'.repeat(40), 'Techcheck (#50)'), commit('9'.repeat(40), 'Ohne PR')])
    }))
    const page = await loadCommitPage(cfg, 1)
    expect(page.commits.map(c => c.live)).toEqual([true, false])
    expect(page.pendingCount).toBe(1)
  })

  it('findet PR-Nummern nur in Klammern', () => {
    expect([...mentionedPrs(['A (#50) (#53)', '* B (#51)\nFehler #1227 im Log'])]).toEqual([50, 53, 51])
  })

  it('zeigt bei Fehlern den letzten Stand', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => url.includes('/compare/') ? json({ commits: [] }) : json([commit('c'.repeat(40), 'Erst')])))
    await loadCommitPage(cfg, 1, 0)
    vi.stubGlobal('fetch', vi.fn(async () => json({ message: 'rate limit' }, { status: 403, headers: { 'x-ratelimit-remaining': '0' } })))
    const page = await loadCommitPage(cfg, 1, 11 * 60_000)
    expect(page.stale).toBe(true)
    expect(page.commits[0]!.title).toBe('Erst')
  })

  it('meldet das Abfragelimit verständlich, wenn nichts vorliegt', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({}, { status: 403, headers: { 'x-ratelimit-remaining': '0' } })))
    await expect(loadCommitPage(cfg, 1)).rejects.toThrow(/Abfragelimit/)
  })

  it('ohne ausgerollten Zweig keine Markierung und kein Vergleich', async () => {
    const fn = vi.fn(async () => json([commit('d'.repeat(40), 'X')]))
    vi.stubGlobal('fetch', fn)
    const page = await loadCommitPage({ ...cfg, liveBranch: '' }, 1)
    expect(page.commits[0]!.live).toBeNull()
    expect(page.pendingCount).toBeNull()
    expect(fn).toHaveBeenCalledTimes(1)
  })

  it('sendet das Token nur, wenn gesetzt', async () => {
    const fn = vi.fn(async (_url: string, _init?: RequestInit) => json([]))
    vi.stubGlobal('fetch', fn)
    await loadCommitPage({ ...cfg, liveBranch: '', token: 'geheim' }, 1)
    expect((fn.mock.calls[0]![1]!.headers as Record<string, string>).Authorization).toBe('Bearer geheim')
  })
})
