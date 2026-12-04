/**
 * Angemeldete Person im Browser: Zustand, Akte, Rechte (nur für Navigation und Anzeige).
 * Die Wahrheit liegt beim Server, der jede Aktion selbst prüft.
 */
function meFetcher() {
  // Auf der SSR-Landingpage Cookies der Anfrage weiterreichen
  const requestFetch = useRequestFetch()
  return () => requestFetch('/api/auth/me')
}

export type Me = Awaited<ReturnType<ReturnType<typeof meFetcher>>>
export type MemberMe = Extract<Me, { member: unknown }>

export function useAuth() {
  const me = useState<Me | null>('auth:me', () => null)
  const fetchMe = meFetcher()

  async function refresh(): Promise<Me> {
    me.value = await fetchMe()
    return me.value
  }

  async function ensure(): Promise<Me> {
    return me.value ?? refresh()
  }

  async function logout() {
    await $fetch('/api/auth/logout', { method: 'POST' })
    me.value = { state: 'anonymous' }
    await navigateTo('/')
  }

  return { me, refresh, ensure, logout }
}

/** Link zu „Mit Discord anmelden“ */
export function discordLoginHref(opts: { remember: boolean, redirect?: string }) {
  const q = new URLSearchParams()
  if (opts.remember) q.set('bleiben', '1')
  if (opts.redirect) q.set('redirect', opts.redirect)
  const s = q.toString()
  return `/auth/discord${s ? `?${s}` : ''}`
}
