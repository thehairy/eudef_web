/**
 * Browser und Bildschirm fürs BUG-Ticket (Feedback & Wünsche). Nur bei Fehlern mitgeschickt und im Formular
 * angekündigt; keine Kennungen, nur was zum Nachstellen hilft. Form: WishClient in @eudef/domain.
 */
import type { WishClient } from '@eudef/domain'

export function collectClient(): WishClient | null {
  if (typeof window === 'undefined') return null
  const dark = window.matchMedia?.('(prefers-color-scheme: dark)')
  return {
    ua: navigator.userAgent.slice(0, 400),
    viewport: { w: Math.round(window.innerWidth), h: Math.round(window.innerHeight) },
    screen: { w: Math.round(window.screen.width), h: Math.round(window.screen.height) },
    dpr: Math.round((window.devicePixelRatio || 1) * 100) / 100,
    touch: (navigator.maxTouchPoints ?? 0) > 0,
    lang: (navigator.language || '').slice(0, 35),
    dark: dark ? dark.matches : null,
  }
}
