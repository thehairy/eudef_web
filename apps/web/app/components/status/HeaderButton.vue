<script setup lang="ts">
/**
 * Statussymbol im Seitenkopf neben „Feedback“: führt zu 05.3 Serverstatus. Läuft alles, nur das Symbol; bei Ausfall,
 * Wartung, Langsamkeit oder einer Wartung in den nächsten 24 Stunden steht daneben ein Kurztext mit Punkt
 * (pulsierend, solange etwas nicht läuft). Unter 900 px fällt der Text weg, der Punkt rückt in die Ecke.
 * tile: Kachel im Schnellzugriff der Handy-Navigation (portal.mobilehead), immer beschriftet („Serverstatus“ oder Kurztext).
 */
import { headerStatus } from '@eudef/domain'

const props = defineProps<{ tile?: boolean }>()

const { data } = useStatusSummary()
const now = ref(new Date())
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  timer = setInterval(() => (now.value = new Date()), 60_000)
})
onBeforeUnmount(() => clearInterval(timer))

const status = computed(() => {
  const d = data.value
  if (!d || !d.services.length) return null
  return headerStatus({ services: d.services, notices: d.notices, planned: d.planned ?? [] }, now.value)
})
const pulse = computed(() => status.value?.state === 'down' || status.value?.state === 'slow' || status.value?.state === 'maint')
const dotColor = computed(() => ({
  down: 'bg-danger',
  slow: 'bg-warn',
  maint: 'bg-accent',
  planned: 'bg-accent',
} as Record<string, string>)[status.value?.state ?? ''] ?? '')
</script>

<template>
  <NuxtLink
    v-if="status"
    to="/portal/status"
    class="relative items-center gap-2 rounded-md border text-[13px] font-medium no-underline"
    :class="[
      props.tile ? ['flex h-11 min-w-0 justify-start gap-2.5 px-3', status.text ? 'col-span-2' : ''] : 'inline-flex h-10 min-w-10 justify-center',
      props.tile ? '' : status.text ? 'px-3 max-[899px]:w-10 max-[899px]:px-0' : 'w-10',
      {
        'border-line-control bg-bg text-ink hover:border-accent hover:text-accent-text': status.state !== 'down' && status.state !== 'slow' && status.state !== 'maint',
        'border-danger bg-danger-soft text-danger-text': status.state === 'down',
        'border-warn bg-warn-soft text-warn-text': status.state === 'slow',
        'border-accent bg-accent-soft text-accent-text': status.state === 'maint',
      },
    ]"
    :title="`${status.sentence} Klick: zur Statusseite.`"
    :aria-label="`Serverstatus: ${status.sentence}`"
    :data-state="status.state"
    data-testid="status-header"
  >
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    ><path d="M22 12h-4l-3 9L9 3l-3 9H2" /></svg>
    <template v-if="status.text">
      <span
        class="relative flex size-2 shrink-0"
        :class="props.tile ? 'order-last ml-auto' : 'max-[899px]:absolute max-[899px]:top-1.5 max-[899px]:right-1.5'"
        aria-hidden="true"
      >
        <span
          v-if="pulse"
          class="absolute inline-flex size-full rounded-full opacity-75 motion-safe:animate-ping"
          :class="dotColor"
        />
        <span
          class="relative inline-flex size-2 rounded-full"
          :class="dotColor"
        />
      </span>
      <span
        class="whitespace-nowrap"
        :class="props.tile ? 'truncate' : 'max-[899px]:sr-only'"
        data-testid="status-header-text"
      >{{ status.text }}</span>
    </template>
    <span
      v-else-if="props.tile"
      class="truncate"
    >Serverstatus</span>
  </NuxtLink>
</template>
