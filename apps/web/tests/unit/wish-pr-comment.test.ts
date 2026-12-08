import { afterEach, describe, expect, it, vi } from 'vitest'
import type { GithubConfig } from '../../server/lib/github.ts'
import { commentLinkedPulls, wishPrCommentBody, wishPrMarker } from '../../server/lib/wish-pr-comment.ts'

const cfg: GithubConfig = { repo: 'muster/portal', token: 'tok', branch: 'main', liveBranch: 'live', apiBase: 'https://gh.test' }
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

/** GitHub-Attrappe: Kommentare je PR im Speicher; PR 404 gibt es nicht */
function stub(existing: Record<number, string[]> = {}) {
  const store = new Map<number, string[]>(Object.entries(existing).map(([k, v]) => [Number(k), [...v]]))
  const fn = vi.fn(async (url: string, init?: RequestInit) => {
    const m = /\/repos\/muster\/portal\/issues\/(\d+)\/comments/.exec(url)
    if (!m) return json({}, 404)
    const n = Number(m[1])
    if (n === 404) return json({ message: 'Not Found' }, 404)
    if ((init?.method ?? 'GET') === 'GET') return json((store.get(n) ?? []).map(body => ({ body })))
    store.set(n, [...(store.get(n) ?? []), JSON.parse(String(init!.body)).body])
    return json({ id: 1 }, 201)
  })
  vi.stubGlobal('fetch', fn)
  return { fn, store }
}

afterEach(() => vi.unstubAllGlobals())

describe('PR-Kommentar beim Verknüpfen', () => {
  it('nennt nur Nummer, Art und Link, keinen Titel oder Namen', () => {
    const body = wishPrCommentBody('BUG-7', 'bug', 'https://portal.example/')
    expect(body).toContain(wishPrMarker('BUG-7'))
    expect(body).toContain('**BUG-7** (Fehler)')
    expect(body).toContain('(https://portal.example/entwickler/tickets?t=BUG-7)')
    expect(wishPrCommentBody('WUN-3', 'wish', '')).not.toContain('http')
  })

  it('kommentiert je PR einmal, überspringt vorhandene, meldet Fehler', async () => {
    const { fn, store } = stub({ 5: [`${wishPrMarker('BUG-7')}\nschon da`] })
    const r = await commentLinkedPulls({ cfg, origin: 'https://portal.example' }, 'BUG-7', 'bug', [4, 5, 404])
    expect(r).toEqual({ posted: [4], skipped: [5], failed: [404] })
    expect(store.get(4)?.[0]).toContain('Verknüpft mit Ticket **BUG-7**')
    expect(fn.mock.calls.find(([, i]) => i?.method === 'POST')?.[1]?.headers).toMatchObject({ Authorization: 'Bearer tok' })
    // Erneut verknüpft (gelöst und wieder dran): kein zweiter Kommentar
    expect(await commentLinkedPulls({ cfg, origin: '' }, 'BUG-7', 'bug', [4])).toEqual({ posted: [], skipped: [4], failed: [] })
  })

  it('ohne Schreib-Token gar kein Aufruf, alles als fehlgeschlagen', async () => {
    const { fn } = stub()
    expect(await commentLinkedPulls({ cfg: { ...cfg, token: '' }, origin: '' }, 'FED-1', 'feedback', [1, 2])).toEqual({ posted: [], skipped: [], failed: [1, 2] })
    expect(await commentLinkedPulls(null, 'FED-1', 'feedback', [])).toEqual({ posted: [], skipped: [], failed: [] })
    expect(fn).not.toHaveBeenCalled()
  })
})
