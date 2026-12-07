/**
 * Entwicklerportal (/entwickler): nur angemeldete, freigeschaltete Superuser. Ohne Anmeldung zum Login,
 * alle anderen zurück ins Einsatzportal. Der Server prüft jede Abfrage zusätzlich (requireSuperuser).
 */
export default defineNuxtRouteMiddleware(async (to) => {
  if (to.path !== '/entwickler' && !to.path.startsWith('/entwickler/')) return
  const { ensure } = useAuth()
  const me = await ensure()
  if (me.state === 'anonymous') return navigateTo({ path: '/login', query: { redirect: to.fullPath } })
  if (me.state !== 'member' || !me.member?.isSuperuser) return navigateTo('/portal')
})
