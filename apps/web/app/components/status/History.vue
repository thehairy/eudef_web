<script setup lang="ts">
/** Verlauf der letzten 30 Tage: ein Balken je Tag, Farbe = schlimmster Zustand des Tages; Text im Tooltip */
import type { HistoryDay } from '@eudef/domain'
import { fmtDay } from '~/utils/format'

const props = defineProps<{ days: HistoryDay[], availability: number | null }>()

const min = (n: number) => (n >= 60 ? `${Math.floor(n / 60)} h ${String(n % 60).padStart(2, '0')} min` : `${n} min`)
function text(d: HistoryDay) {
  const parts: string[] = []
  if (d.downMinutes) parts.push(`${min(d.downMinutes)} ausgefallen`)
  if (d.slowMinutes) parts.push(`${min(d.slowMinutes)} eingeschränkt`)
  if (d.maintMinutes) parts.push(`${min(d.maintMinutes)} Wartung`)
  if (!parts.length) parts.push(d.code === 'n' ? 'keine Messung bzw. aus' : 'ohne Störung')
  return `${fmtDay(d.date)}: ${parts.join(', ')}`
}
const pct = computed(() => (props.availability === null ? '–' : `${props.availability.toLocaleString('de-DE', { maximumFractionDigits: 2 })} %`))
</script>

<template>
  <div>
    <EuLabel>VERLAUF {{ days.length }} TAGE</EuLabel>
    <div
      class="mt-1.5 mb-1 flex h-7 items-stretch gap-0.5"
      role="list"
      :aria-label="`Verlauf der letzten ${days.length} Tage`"
    >
      <span
        v-for="d in days"
        :key="d.date"
        role="listitem"
        :title="text(d)"
        :aria-label="text(d)"
        :data-code="d.code"
        class="min-w-0 flex-1 rounded-[1px] hover:outline hover:outline-ink"
        :class="{
          'bg-ok-text/75': d.code === 'o',
          'bg-warn': d.code === 'w',
          'bg-danger': d.code === 'd',
          'bg-accent': d.code === 'm',
          'bg-surface-300': d.code === 'n',
        }"
      />
    </div>
    <div class="flex justify-between font-mono text-[10px] tracking-[0.04em] text-ink-dim">
      <span>vor {{ days.length }} Tagen</span>
      <span><b class="font-medium text-ink-soft">{{ pct }}</b> verfügbar</span>
      <span>heute</span>
    </div>
  </div>
</template>
