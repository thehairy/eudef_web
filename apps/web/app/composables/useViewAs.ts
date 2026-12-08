/**
 * Entwicklerportal › 08 Als Mitglied ansehen im Browser: läuft eine Ansicht (aus /api/auth/me), und sie beenden.
 * Beenden lädt die Seite ganz neu, damit kein Stand des Mitglieds (Benachrichtigungen, Zähler, Seitendaten) im
 * Browser hängen bleibt. Der Server erzwingt Ende und „nur lesen“ selbst; das hier ist nur die Anzeige.
 */
export function useViewAs() {
  const { me } = useAuth()
  const viewAs = computed(() => (me.value && 'viewAs' in me.value ? me.value.viewAs ?? null : null))

  async function end(to = '/entwickler/ansicht') {
    try {
      await $fetch('/api/dev/view-as/end', { method: 'POST' })
    }
    finally {
      window.location.assign(to)
    }
  }

  return { viewAs, end }
}
