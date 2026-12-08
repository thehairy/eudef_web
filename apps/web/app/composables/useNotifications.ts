/*
 * Benachrichtigungen der angemeldeten Person (Glocke im Seitenkopf, Pflicht-Bestätigung im Portal-Layout,
 * Seite /portal/benachrichtigungen). Ein gemeinsamer Schlüssel, damit Glocke und Seite denselben Stand zeigen.
 * Lädt bei jedem Seitenwechsel, beim Zurückkehren in den Tab und jede Minute im Hintergrund nach.
 */
export type NotificationItem = {
  id: number
  kind: 'announcement' | 'system' | 'welcome'
  title: string
  body: string
  link: string | null
  requiresAck: boolean
  createdAt: string
  by: string | null
  readAt: string | null
  ackAt: string | null
}

export const NOTIFICATION_KIND_LABEL: Record<NotificationItem['kind'], string> = {
  announcement: 'Ankündigung',
  system: 'System',
  welcome: 'Willkommen',
}

const POLL_MS = 60_000

export function useNotifications(opts: { poll?: boolean } = {}) {
  const { me } = useAuth()
  const member = computed(() => me.value?.state === 'member')
  const { data, refresh: load, status } = useFetch<{ items: NotificationItem[], pending: NotificationItem[], unread: number, total: number }>('/api/notifications', {
    key: 'notifications',
    immediate: member.value,
    dedupe: 'defer',
    default: () => ({ items: [], pending: [], unread: 0, total: 0 }),
  })
  const refresh = () => (member.value ? load() : Promise.resolve())

  if (opts.poll) {
    let timer: ReturnType<typeof setInterval> | undefined
    const reload = () => {
      if (document.visibilityState === 'visible') void refresh()
    }
    onMounted(() => {
      if (status.value === 'success' && !useNuxtApp().isHydrating) void refresh()
      document.addEventListener('visibilitychange', reload)
      timer = setInterval(reload, POLL_MS)
    })
    onBeforeUnmount(() => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', reload)
    })
  }

  async function markRead(ids: number[] = []) {
    // Als Mitglied ansehen (08): nichts als gelesen markieren, auch nicht nur im Browser
    if (me.value?.state === 'member' && me.value.viewAs) return
    const now = new Date().toISOString()
    // Sofort anzeigen, der Server zieht nach
    let marked = 0
    for (const n of data.value.items) {
      if (!n.readAt && (!ids.length || ids.includes(n.id))) {
        n.readAt = now
        marked++
      }
    }
    data.value.unread = ids.length ? Math.max(0, data.value.unread - marked) : 0
    await $fetch('/api/notifications/read', { method: 'POST', body: { ids } })
    await refresh()
  }

  async function acknowledge(id: number) {
    await $fetch(`/api/notifications/${id}/ack`, { method: 'POST' })
    await refresh()
  }

  return { data, refresh, markRead, acknowledge }
}
