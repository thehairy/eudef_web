/**
 * Entwicklerportal (/entwickler): nur angemeldete, freigeschaltete Superuser. Ohne Anmeldung zum Login,
 * alle anderen zurück ins Einsatzportal. Der Server prüft jede Abfrage zusätzlich (requireSuperuser).
 * Während einer Ansicht als Mitglied (08) ist man für das Portal das Mitglied, also kein Superuser: Dann bleibt nur
 * die Seite 08 offen, um die Ansicht zu beenden; alle anderen Seiten des Entwicklerportals führen dorthin.
 */
export default defineNuxtRouteMiddleware(async (to) => {
  if (to.path !== '/entwickler' && !to.path.startsWith('/entwickler/')) return
  const { ensure } = useAuth()
  const me = await ensure()
  if (me.state === 'anonymous') return navigateTo({ path: '/login', query: { redirect: to.fullPath } })
  if ('viewAs' in me && me.viewAs) return to.path.replace(/\/+$/, '') === '/entwickler/ansicht' ? undefined : navigateTo('/entwickler/ansicht')
  if (me.state !== 'member' || !me.member?.isSuperuser) return navigateTo('/portal')
})
