/*
 * Skilltree Phase 4: Skills aus dem Portal ins LMS melden.
 *
 * Meldung = POST /api/projects/<p>/skills/<s> mit dem Token des Mitglieds (proxy_user) und `timestamp`.
 * SkillTree 5.0 prüft im FORM-Modus CSRF auch bei Bearer-Aufrufen (ClientEndpointCsrfRequestMatcher): verlangt wird
 * das Cookie XSRF-TOKEN und derselbe Wert im Kopf X-XSRF-TOKEN (Double Submit). Das Cookie setzt das LMS bei jedem
 * Aufruf (CsrfCookieFilter), z. B. bei GET /public/status. Ältere Versionen brauchen das nicht → erst ohne, bei 403
 * mit CSRF erneut versuchen.
 */
import { z } from 'zod'
import { ServiceError } from './member-admin.ts'
import type { Db } from './people.ts'
import { call, forgetSkilltreeToken, loadSkilltree, normalizeUsername, skilltreeToken } from './skilltree.ts'
import type { Fetcher, SkilltreeConfig, SkilltreeEnv, SkilltreeProject } from './skilltree.ts'
import { and, eq, isNotNull, schema as s } from '@eudef/db'

/** Antwort des LMS auf eine Meldung (SkillEventResult); nur was wir anzeigen/auswerten */
const EventResult = z.object({
  skillApplied: z.boolean().nullish(),
  explanation: z.string().nullish(),
  pointsEarned: z.number().nullish(),
  completed: z.array(z.object({ type: z.string().nullish(), name: z.string().nullish(), id: z.string().nullish() }).passthrough()).nullish().catch(null),
}).passthrough()
export type SkillEventResult = z.infer<typeof EventResult>

export interface ReportAttempt {
  /** 'plain' = nur Bearer, 'csrf' = Bearer + XSRF-Cookie/Kopf */
  mode: 'plain' | 'csrf'
  status: number | null
  /** gekürzter Antworttext bzw. Fehlermeldung */
  detail: string
}

/** XSRF-TOKEN aus den Set-Cookie-Köpfen einer Antwort */
export function xsrfFromResponse(res: Response): string | null {
  const list = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : [res.headers.get('set-cookie') ?? '']
  for (const c of list) {
    const m = /(?:^|[,;]\s*)XSRF-TOKEN=([^;,\s]*)/.exec(c)
    if (m?.[1]) return decodeURIComponent(m[1])
  }
  return null
}

async function fetchXsrf(cfg: SkilltreeConfig, fetcher: Fetcher): Promise<string | null> {
  const res = await call(fetcher, `${cfg.url}/public/status`)
  return xsrfFromResponse(res)
}

const short = (t: string) => (t.length > 300 ? `${t.slice(0, 300)}…` : t)

async function postOnce(cfg: SkilltreeConfig, project: SkilltreeProject, skillId: string, token: string, body: Record<string, unknown>, fetcher: Fetcher, xsrf: string | null) {
  const url = `${cfg.url}/api/projects/${encodeURIComponent(project.projectId)}/skills/${encodeURIComponent(skillId)}`
  const res = await call(fetcher, url, {
    method: 'POST',
    headers: {
      'authorization': `Bearer ${token}`,
      'content-type': 'application/json',
      ...(xsrf ? { 'x-xsrf-token': xsrf, 'cookie': `XSRF-TOKEN=${encodeURIComponent(xsrf)}` } : {}),
    },
    body: JSON.stringify(body),
  })
  const text = await res.text().catch(() => '')
  let parsed: SkillEventResult | null = null
  if (res.ok) {
    try {
      const r = EventResult.safeParse(JSON.parse(text))
      if (r.success) parsed = r.data
    }
    catch { /* kein JSON */ }
  }
  return { status: res.status, ok: res.ok, text, parsed }
}

/** Höchstlänge der Begründung (approvalRequestedMsg); SkillTree begrenzt sie selbst, wir kürzen vorher */
const MESSAGE_MAX = 250

/**
 * Einen Skill für einen LMS-Benutzer melden. `message` landet bei Skills mit Genehmigung als Begründung im LMS
 * (approvalRequestedMsg), z. B. Name des Mitglieds und Grund. Liefert alle Versuche (für die Diagnose) und das
 * Ergebnis des erfolgreichen Versuchs. Wirft nur bei Token-/Netzfehlern.
 */
export async function reportSkilltreeSkill(cfg: SkilltreeConfig, project: SkilltreeProject, username: string, skillId: string, timestamp: number, fetcher: Fetcher = fetch, opts: { message?: string } = {}) {
  const token = await skilltreeToken(cfg, project, username, fetcher)
  const msg = opts.message?.trim()
  const body = { timestamp, ...(msg ? { approvalRequestedMsg: msg.length > MESSAGE_MAX ? `${msg.slice(0, MESSAGE_MAX - 1)}…` : msg } : {}) }
  const attempts: ReportAttempt[] = []
  let r = await postOnce(cfg, project, skillId, token, body, fetcher, null)
  attempts.push({ mode: 'plain', status: r.status, detail: short(r.text) })
  if (r.status === 403) {
    const xsrf = await fetchXsrf(cfg, fetcher)
    if (!xsrf) {
      attempts.push({ mode: 'csrf', status: null, detail: 'Das LMS hat kein XSRF-TOKEN-Cookie gesetzt.' })
    }
    else {
      r = await postOnce(cfg, project, skillId, token, body, fetcher, xsrf)
      attempts.push({ mode: 'csrf', status: r.status, detail: short(r.text) })
    }
  }
  const okAttempt = r.ok ? attempts.at(-1)! : null
  return { ok: r.ok, mode: okAttempt?.mode ?? null, result: r.parsed, attempts }
}

/** Stand eines Skills nach der Meldung (Punkte, erreicht, Genehmigung) */
const SkillState = z.object({
  skill: z.string().nullish(),
  points: z.number().nullish(),
  totalPoints: z.number().nullish(),
  achievedOn: z.union([z.string(), z.number()]).nullish(),
  selfReporting: z.object({ type: z.string().nullish(), requestedOn: z.number().nullish(), approved: z.boolean().nullish() }).passthrough().nullish().catch(null),
}).passthrough()

const Input = z.object({
  projectId: z.string().trim().min(1).max(128),
  skillId: z.string().trim().min(1).max(128),
  username: z.string().max(128).optional(),
})
export type ReportTestInput = z.input<typeof Input>

/**
 * Superuser-Diagnose „Meldung testen“: meldet einen Skill für einen Benutzer (Standard: eigene Verknüpfung) und
 * zeigt jeden Versuch samt Antwort sowie den Stand des Skills danach. Schreibt wirklich ins LMS – gedacht für ein
 * Testprojekt.
 */
export async function testSkilltreeReport(db: Db, env: SkilltreeEnv, actorId: number, raw: ReportTestInput, fetcher: Fetcher = fetch) {
  const input = Input.parse(raw)
  const cfg = await loadSkilltree(db, env)
  if (!cfg.url) throw new ServiceError('Es ist keine Adresse eingetragen.', 400)
  const project = cfg.projects.find(p => p.projectId === input.projectId)
  if (!project) throw new ServiceError('Dieses Projekt ist nicht eingetragen.', 404)
  if (!project.secret) throw new ServiceError('Für dieses Projekt fehlt das Secret.', 409)
  let username = input.username ? normalizeUsername(input.username) : ''
  if (!username) {
    const [own] = await db.select({ u: s.skilltreeLink.username }).from(s.skilltreeLink).where(and(eq(s.skilltreeLink.memberId, actorId), isNotNull(s.skilltreeLink.confirmedAt)))
    username = own?.u ?? ''
  }
  if (!username) throw new ServiceError('Bitte einen Benutzernamen angeben (oder das eigene Konto verknüpfen).', 400)

  forgetSkilltreeToken(cfg, project, username)
  // Begründung wie bei echten Meldungen: Rufname des verknüpften Mitglieds, sonst der Benutzername
  const [who] = await db.select({ callsign: s.member.callsign }).from(s.skilltreeLink)
    .innerJoin(s.member, eq(s.member.id, s.skilltreeLink.memberId)).where(eq(s.skilltreeLink.username, username))
  const message = `EUDEF-Portal: ${who?.callsign ?? username} – Meldung testen (Adminpanel)`
  let report: Awaited<ReturnType<typeof reportSkilltreeSkill>>
  try {
    report = await reportSkilltreeSkill(cfg, project, username, input.skillId, Date.now(), fetcher, { message })
  }
  catch (e) {
    return { username, ok: false, mode: null, result: null, attempts: [{ mode: 'plain' as const, status: null, detail: e instanceof Error ? e.message : 'Fehler' }], after: null }
  }
  let after: z.infer<typeof SkillState> | null = null
  try {
    const token = await skilltreeToken(cfg, project, username, fetcher)
    const res = await call(fetcher, `${cfg.url}/api/projects/${encodeURIComponent(project.projectId)}/skills/${encodeURIComponent(input.skillId)}/summary`, { headers: { authorization: `Bearer ${token}` } })
    if (res.ok) {
      const r = SkillState.safeParse(await res.json())
      if (r.success) after = r.data
    }
  }
  catch { /* Stand danach ist nur Zusatz */ }
  return {
    username,
    ...report,
    after: after && {
      name: after.skill ?? null,
      points: after.points ?? null,
      totalPoints: after.totalPoints ?? null,
      achieved: after.achievedOn !== null && after.achievedOn !== undefined,
      approval: after.selfReporting?.type === 'Approval' ? { requested: !!after.selfReporting.requestedOn, approved: !!after.selfReporting.approved } : null,
    },
  }
}

/** Wartezeit nach einem Fehler: 15 min, verdoppelt je Versuch, höchstens 24 h */
export const retryAfterMs = (tries: number) => Math.min(15 * 60_000 * 2 ** Math.max(0, tries - 1), 24 * 3_600_000)

/**
 * Antwort des LMS auswerten (SkillEventsTransactionalService, 5.0.5): angerechnet; Genehmigung angefragt (auch „schon
 * angefragt“); „This skill reached its maximum points“ = hatte den Skill schon (LMS ändert nichts, keine Anfrage);
 * sonst nicht angerechnet (Abhängigkeiten, Zeitfenster, Gruppe aus). 2xx ohne lesbare Antwort gilt als angerechnet.
 */
export function reportOutcome(r: SkillEventResult | null | undefined): 'applied' | 'approval' | 'already' | 'notApplied' {
  // Antwort ohne lesbares JSON trotz 2xx: wie bisher als angenommen werten
  if (!r || r.skillApplied) return 'applied'
  const why = r.explanation ?? ''
  if (/approval/i.test(why)) return 'approval'
  if (/maximum points/i.test(why)) return 'already'
  return 'notApplied'
}
