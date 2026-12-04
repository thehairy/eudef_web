import { accessHome, canOpenPortalPath } from '@eudef/domain'

/**
 * Alle Links ins Portal führen ohne Anmeldung zum Login (ZK-14); je nach Zugang weiter zu
 * „Profil nicht freigeschaltet“, „Zugang gesperrt“ oder zur Erstanmeldung.
 */
export default defineNuxtRouteMiddleware(async (to) => {
  if (to.path !== '/portal' && !to.path.startsWith('/portal/')) return
  const { ensure } = useAuth()
  const me = await ensure()
  if (me.state === 'anonymous') {
    return navigateTo({ path: '/login', query: to.fullPath === '/portal' ? {} : { redirect: to.fullPath } })
  }
  if (!canOpenPortalPath(me.state, to.path)) return navigateTo(accessHome(me.state))
})
