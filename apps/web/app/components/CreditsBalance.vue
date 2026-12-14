<script setup lang="ts">
import { formatCredits } from '@eudef/domain'

/*
 * Punkteshop: verfügbares Guthaben oben neben der Glocke (Feature-Schalter shop.credits, nur mit Konto). Ein Tipp öffnet
 * den Kontoauszug. Auf dem Handy (unter 900px) wandert der Knopf mit Feedback und Glocke in die Kopfleiste; dort steht nur
 * die Zahl ohne Symbol, damit die Leiste nicht überläuft. Vorgemerktes steht im Titel und im Kontoauszug.
 * tile: Kachel im Schnellzugriff der Handy-Navigation (portal.mobilehead) mit Symbol, Zahl und Währung.
 */
const props = defineProps<{ tile?: boolean }>()
const { on, summary } = useCredits({ poll: true })
const show = computed(() => on.value && !!summary.value?.account)
const title = computed(() => {
  const s = summary.value
  if (!s) return ''
  const held = s.held ? `, vorgemerkt ${formatCredits(s.held)}` : ''
  return `${s.currency}: verfügbar ${formatCredits(s.available)} (Kontostand ${formatCredits(s.balance)}${held})`
})
</script>

<template>
  <NuxtLink
    v-if="show && summary"
    to="/portal/bibliothek?reiter=konto"
    class="items-center gap-2 rounded-md border border-line-control bg-bg px-3 text-[13px] font-medium no-underline hover:border-accent hover:text-accent-text"
    :class="[
      summary.available < 0 ? 'text-danger-text' : 'text-ink',
      props.tile ? 'col-span-2 flex h-11 min-w-0 gap-2.5' : 'inline-flex h-10 max-[899px]:min-w-10 max-[899px]:justify-center max-[899px]:px-1.5 max-[899px]:text-[12px]',
    ]"
    :title="title"
    :aria-label="title"
    data-testid="credits-balance"
  >
    <svg
      class="shrink-0"
      :class="props.tile ? '' : 'max-[899px]:hidden'"
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    ><circle
      cx="12"
      cy="12"
      r="9"
    /><path d="M14.5 9.5a2.5 2.5 0 0 0-2.5-1.5c-1.4 0-2.5.8-2.5 2s1.1 1.7 2.5 2 2.5.8 2.5 2-1.1 2-2.5 2a2.5 2.5 0 0 1-2.5-1.5M12 6.5v1.5M12 16v1.5" /></svg>
    <span
      class="font-mono tabular-nums"
      data-testid="credits-balance-value"
    >{{ formatCredits(summary.available) }}</span>
    <span
      class="text-ink-muted"
      :class="props.tile ? 'truncate' : 'max-[1099px]:sr-only'"
    >{{ summary.currency }}</span>
  </NuxtLink>
</template>
