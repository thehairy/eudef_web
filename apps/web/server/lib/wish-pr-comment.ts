/**
 * Tickets ↔ Pull Requests: Wird ein PR mit einem Ticket verknüpft (Schublade oder Deploy-Dialog), schreibt das
 * Portal einen kurzen Kommentar in den PR. Das Repo ist öffentlich, deshalb nur Ticketnummer, Art und Link
 * (der Link führt hinter den Login, nur Superuser sehen das Ticket); kein Titel, keine Namen, kein Text.
 * Je PR und Ticket höchstens ein Kommentar (Kennung im Kommentar). Fehler halten das Speichern nie auf.
 */
import { WISH_KIND_LABEL, type WishKind } from '@eudef/domain'
import { type GithubConfig, ghHeaders, TIMEOUT_MS } from './github.ts'

export interface WishPrLink {
  /** Portal-Repo mit Schreib-Token (eigenes vor Deploy- vor Portal-Token) */
  cfg: GithubConfig
  /** Öffentliche Adresse des Portals, ohne Schrägstrich am Ende */
  origin: string
}

export interface WishPrCommentResult {
  /** neu kommentiert */
  posted: number[]
  /** hatte den Kommentar schon */
  skipped: number[]
  failed: number[]
}

export const wishPrMarker = (key: string) => `<!-- eudef-ticket:${key} -->`

/** Text des Kommentars (Markdown) */
export function wishPrCommentBody(key: string, kind: WishKind, origin: string): string {
  const link = origin ? `${origin.replace(/\/+$/, '')}/entwickler/tickets?t=${encodeURIComponent(key)}` : ''
  return [
    wishPrMarker(key),
    `Verknüpft mit Ticket **${key}** (${WISH_KIND_LABEL[kind]}) im EUDEF-Portal.`,
    link ? `[Ticket öffnen](${link}) · nur für Superuser sichtbar` : 'Das Ticket ist nur für Superuser im Portal sichtbar.',
  ].join('\n')
}

async function gh(cfg: GithubConfig, method: 'GET' | 'POST', path: string, body?: unknown): Promise<Response> {
  return fetch(`${cfg.apiBase}/repos/${cfg.repo}${path}`, {
    method,
    headers: { ...ghHeaders(cfg), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
}

/** Kommentar in jeden neu verknüpften PR, sofern dort noch keiner für dieses Ticket steht */
export async function commentLinkedPulls(link: WishPrLink | null | undefined, key: string, kind: WishKind, numbers: readonly number[]): Promise<WishPrCommentResult> {
  const out: WishPrCommentResult = { posted: [], skipped: [], failed: [] }
  if (!numbers.length) return out
  if (!link?.cfg.token || !/^[\w.-]+\/[\w.-]+$/.test(link.cfg.repo)) {
    out.failed.push(...numbers)
    return out
  }
  const marker = wishPrMarker(key)
  const body = wishPrCommentBody(key, kind, link.origin)
  for (const n of numbers) {
    try {
      const list = await gh(link.cfg, 'GET', `/issues/${n}/comments?per_page=100`)
      if (list.ok) {
        const comments = await list.json() as { body?: string }[]
        if (comments.some(c => c.body?.includes(marker))) {
          out.skipped.push(n)
          continue
        }
      }
      const res = await gh(link.cfg, 'POST', `/issues/${n}/comments`, { body })
      if (res.ok) out.posted.push(n)
      else out.failed.push(n)
    }
    catch {
      out.failed.push(n)
    }
  }
  return out
}
