/** Skilltree Phase 4: Skill melden, mit CSRF-Double-Submit wie SkillTree 5.0 im FORM-Modus (Attrappe, kein Netz) */
import { describe, expect, it } from 'vitest'
import { reportSkilltreeSkill, xsrfFromResponse } from '../../server/lib/skilltree-report.ts'
import { reportOutcome } from '../../server/lib/skilltree-reports.ts'
import type { Fetcher, SkilltreeConfig } from '../../server/lib/skilltree.ts'

const cfg: SkilltreeConfig = { enabled: true, url: 'https://lms.example.invalid', projects: [{ projectId: 'portal-test', name: 'Test', secret: 'geheim', areaId: null }] }
const project = cfg.projects[0]!

/** LMS-Attrappe; `csrf` = verlangt XSRF-Cookie + gleichen Kopf */
function lms(csrf: boolean, opts: { cookie?: boolean } = {}) {
  const posts: { headers: Record<string, string>, body: unknown }[] = []
  const fetcher: Fetcher = async (u, init) => {
    const path = new URL(u).pathname
    const headers = (init?.headers ?? {}) as Record<string, string>
    if (path === '/oauth/token') return Response.json({ access_token: 'tok', expires_in: 3600 })
    if (path === '/public/status') {
      const h = new Headers({ 'content-type': 'application/json' })
      if (opts.cookie !== false) h.append('set-cookie', 'XSRF-TOKEN=abc%2D123; Path=/')
      return new Response('{"status":"OK"}', { headers: h })
    }
    if (path === '/api/projects/portal-test/skills/frei' && init?.method === 'POST') {
      posts.push({ headers, body: JSON.parse(String(init.body)) })
      const cookie = /XSRF-TOKEN=([^;]+)/.exec(headers.cookie ?? '')?.[1]
      if (csrf && (!cookie || decodeURIComponent(cookie) !== headers['x-xsrf-token'])) return Response.json({ explanation: 'Invalid CSRF token' }, { status: 403 })
      return Response.json({ skillApplied: true, pointsEarned: 10, explanation: 'Skill event was applied', completed: [{ type: 'Badge', id: 'test-abzeichen', name: 'Test-Abzeichen' }] })
    }
    return new Response('?', { status: 404 })
  }
  return { fetcher, posts }
}

describe('Skilltree: Skill melden', () => {
  it('liest das XSRF-Cookie aus Set-Cookie', () => {
    const h = new Headers()
    h.append('set-cookie', 'SESSION=x; Path=/; HttpOnly')
    h.append('set-cookie', 'XSRF-TOKEN=a%2Db; Path=/')
    expect(xsrfFromResponse(new Response('', { headers: h }))).toBe('a-b')
    expect(xsrfFromResponse(new Response(''))).toBeNull()
  })

  it('ohne CSRF-Pflicht reicht ein Versuch (nur Token), timestamp wird mitgeschickt', async () => {
    const { fetcher, posts } = lms(false)
    const r = await reportSkilltreeSkill(cfg, project, 'probe@example.invalid', 'frei', 1796000000000, fetcher)
    expect(r).toMatchObject({ ok: true, mode: 'plain', result: { skillApplied: true, pointsEarned: 10 } })
    expect(r.attempts).toHaveLength(1)
    expect(posts[0]).toMatchObject({ headers: { authorization: 'Bearer tok' }, body: { timestamp: 1796000000000 } })
  })

  it('5.0 mit CSRF: erst 403, dann mit Cookie + Kopf angerechnet', async () => {
    const { fetcher, posts } = lms(true)
    const r = await reportSkilltreeSkill(cfg, project, 'probe2@example.invalid', 'frei', 1796000000000, fetcher)
    expect(r.ok).toBe(true)
    expect(r.mode).toBe('csrf')
    expect(r.attempts.map(a => [a.mode, a.status])).toEqual([['plain', 403], ['csrf', 200]])
    expect(posts[1]!.headers).toMatchObject({ 'x-xsrf-token': 'abc-123', 'cookie': 'XSRF-TOKEN=abc-123' })
    expect(r.result?.completed?.[0]?.name).toBe('Test-Abzeichen')
  })

  it('setzt das LMS kein Cookie, steht das in der Diagnose', async () => {
    const { fetcher } = lms(true, { cookie: false })
    const r = await reportSkilltreeSkill(cfg, project, 'probe3@example.invalid', 'frei', 1796000000000, fetcher)
    expect(r.ok).toBe(false)
    expect(r.attempts.at(-1)).toMatchObject({ mode: 'csrf', status: null, detail: expect.stringContaining('kein XSRF-TOKEN') })
  })
})

describe('Skilltree: Antwort auf eine Meldung auswerten', () => {
  it('angerechnet, Genehmigung, schon erreicht, nicht angerechnet', () => {
    expect(reportOutcome({ skillApplied: true, explanation: 'Skill event was applied' })).toBe('applied')
    expect(reportOutcome(null)).toBe('applied')
    expect(reportOutcome({ skillApplied: false, explanation: 'Skill was submitted for approval' })).toBe('approval')
    expect(reportOutcome({ skillApplied: false, explanation: 'This skill was already submitted for approval and is still pending approval' })).toBe('approval')
    expect(reportOutcome({ skillApplied: false, explanation: 'This skill reached its maximum points' })).toBe('already')
    expect(reportOutcome({ skillApplied: false, explanation: 'Not all dependent skills have been achieved.' })).toBe('notApplied')
  })
})
