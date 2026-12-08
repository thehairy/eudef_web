<script setup lang="ts">
import { NOTIFICATION_KIND_LABEL, type NotificationItem } from '~/composables/useNotifications'
import { fmtWhen } from '~/utils/format'

/*
 * Glocke oben rechts im Seitenkopf: Zähler ungelesener Benachrichtigungen, Klick öffnet die letzten acht.
 * Auf dem Handy (unter 900px) sitzt die Glocke in der Kopfleiste; das Fenster liegt dann fest unter der Leiste über die ganze Breite.
 * Ein Eintrag öffnet sein Ziel (Link oder das Benachrichtigungscenter) und gilt dann als gelesen.
 */
const { me } = useAuth()
const { data, markRead } = useNotifications({ poll: true })
const open = ref(false)
const root = ref<HTMLElement | null>(null)

const canSend = computed(() => {
  const m = me.value && 'member' in me.value ? me.value.member : null
  return !!m && (m.permissions as string[]).includes('notify.send')
})
const latest = computed(() => data.value.items.slice(0, 8))
const badge = computed(() => (data.value.unread > 99 ? '99+' : String(data.value.unread)))

function onDocClick(e: MouseEvent) {
  if (open.value && root.value && !root.value.contains(e.target as Node)) open.value = false
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') open.value = false
}
onMounted(() => {
  document.addEventListener('click', onDocClick)
  document.addEventListener('keydown', onKey)
})
onBeforeUnmount(() => {
  document.removeEventListener('click', onDocClick)
  document.removeEventListener('keydown', onKey)
})
const route = useRoute()
watch(() => route.fullPath, () => (open.value = false))

async function openItem(n: NotificationItem) {
  open.value = false
  if (!n.readAt) void markRead([n.id])
  await navigateTo(n.link || `/portal/benachrichtigungen#n${n.id}`)
}
</script>

<template>
  <div
    ref="root"
    class="relative"
  >
    <button
      type="button"
      class="relative inline-flex size-10 cursor-pointer items-center justify-center rounded-md border border-line-control bg-bg text-ink aria-expanded:border-accent aria-expanded:text-accent-text"
      :aria-label="data.unread ? `Benachrichtigungen, ${data.unread} ungelesen` : 'Benachrichtigungen'"
      :aria-expanded="open"
      aria-haspopup="dialog"
      data-testid="notification-bell"
      @click="open = !open"
    >
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      ><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" /></svg>
      <span
        v-if="data.unread"
        class="absolute -top-1.5 -right-1.5 min-w-5 rounded-full border-2 border-bg bg-accent px-1 font-mono text-[10px] leading-4 font-medium text-on-accent"
        data-testid="notification-count"
      >{{ badge }}</span>
    </button>

    <div
      v-if="open"
      role="dialog"
      aria-label="Benachrichtigungen"
      class="absolute top-full right-0 z-50 mt-2 flex max-h-[min(560px,80vh)] w-[min(400px,calc(100vw-32px))] flex-col rounded-md border border-line-strong bg-surface-100 max-[899px]:fixed max-[899px]:inset-x-2 max-[899px]:top-16 max-[899px]:mt-0 max-[899px]:w-auto max-[899px]:max-h-[calc(100dvh-72px)] max-[899px]:shadow-[0_12px_32px_rgba(0,0,0,0.6)]"
      data-testid="notification-panel"
    >
      <div class="flex items-center justify-between gap-3 border-b border-line px-4 py-2.5">
        <EuLabel>BENACHRICHTIGUNGEN</EuLabel>
        <EuButton
          v-if="data.unread"
          size="s"
          variant="ghost"
          data-testid="notification-read-all"
          @click="markRead()"
        >
          Alle gelesen
        </EuButton>
      </div>
      <ol
        v-if="latest.length"
        class="m-0 flex list-none flex-col overflow-y-auto p-0"
      >
        <li
          v-for="n in latest"
          :key="n.id"
          class="border-b border-line last:border-b-0"
        >
          <button
            type="button"
            class="flex w-full cursor-pointer flex-col gap-1 border-0 border-l-2 bg-transparent px-4 py-3 text-left font-sans text-ink hover:bg-surface-200"
            :class="n.readAt ? 'border-l-transparent' : 'border-l-accent'"
            data-testid="notification-item"
            @click="openItem(n)"
          >
            <span class="flex flex-wrap items-center gap-2">
              <EuChip
                size="s"
                :variant="n.kind === 'announcement' ? 'ok' : n.kind === 'welcome' ? 'gold' : 'muted'"
              >{{ NOTIFICATION_KIND_LABEL[n.kind] }}</EuChip>
              <EuChip
                v-if="n.requiresAck && !n.ackAt"
                size="s"
                variant="pending"
              >Bestätigen</EuChip>
              <span class="ml-auto font-mono text-[11px] text-ink-dim">{{ fmtWhen(n.createdAt) }}</span>
            </span>
            <span
              class="text-[14px] leading-[1.3]"
              :class="n.readAt ? 'font-medium text-ink-soft' : 'font-semibold'"
            >{{ n.title }}</span>
            <span class="line-clamp-2 text-[13px] text-ink-muted">{{ n.body }}</span>
          </button>
        </li>
      </ol>
      <p
        v-else
        class="m-0 px-4 py-6 text-center text-[13px] text-ink-muted"
      >
        Keine Benachrichtigungen.
      </p>
      <div class="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-2.5">
        <NuxtLink
          to="/portal/benachrichtigungen"
          class="text-[13px] no-underline"
          data-testid="notification-all"
        >
          Alle anzeigen <EuGlyph name="arrow-right" />
        </NuxtLink>
        <NuxtLink
          v-if="canSend"
          to="/portal/benachrichtigungen?tab=senden"
          class="text-[13px] no-underline"
        >
          + Benachrichtigung senden
        </NuxtLink>
      </div>
    </div>
  </div>
</template>
