<script setup lang="ts">
/*
 * Missionsuhr auf der Einsatzseite (Wunsch thehairy 09.12.2026): Solange die Mission läuft, zählt sie bis zum
 * geplanten Ende herunter (z. B. für die Bingo-Runde). Ist das Ende vorbei und die Mission noch nicht beendet,
 * zählt sie die Überziehung hoch („+0:23:10“) und sagt, wer beendet: die Leitung oder automatisch um … Uhr.
 * Die Uhr läuft erst im Browser, damit Server- und Browser-HTML gleich bleiben.
 */
import { berlinTime } from '~/utils/mission'

const props = defineProps<{
  endsAt: string | Date
  /** Schließt das Portal automatisch ab? Zeitpunkt, sonst null (nur die Leitung) */
  autoCloseAt: string | Date | null
  /** Darf die Person die Mission beenden? Dann gibt es in der Überziehung den Knopf direkt hier */
  canEnd: boolean
}>()
defineEmits<{ end: [] }>()

const now = ref<number | null>(null)
onMounted(() => {
  now.value = Date.now()
})
/* Läuft nur, solange das Portal vorne ist; beim Zurückkommen springt die Uhr sofort auf die richtige Zeit */
useActiveInterval(() => (now.value = Date.now()), 1000)

const end = computed(() => new Date(props.endsAt).getTime())
const left = computed(() => (now.value === null ? null : end.value - now.value))
const over = computed(() => left.value !== null && left.value <= 0)
const pad = (n: number) => String(n).padStart(2, '0')
function hms(ms: number) {
  const s = Math.floor(Math.abs(ms) / 1000)
  return `${Math.floor(s / 3600)}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`
}
const value = computed(() => (left.value === null ? '–:––:––' : over.value ? `+${hms(left.value)}` : hms(left.value)))
const note = computed(() => {
  const planned = `Ende geplant ${berlinTime(props.endsAt)} Uhr`
  if (!over.value) return planned
  return props.autoCloseAt
    ? `${planned} · schließt automatisch um ${berlinTime(props.autoCloseAt)} Uhr`
    : `${planned} · die Leitung beendet die Mission`
})
</script>

<template>
  <div
    class="flex items-center gap-3 rounded-md border bg-bg/70 px-3.5 py-2"
    :class="over ? 'border-gold-line' : 'border-line'"
    role="timer"
    :aria-label="over ? `Überzogen um ${value}` : `Ende in ${value}`"
    data-testid="mission-clock"
    :data-state="over ? 'overtime' : 'running'"
  >
    <div class="flex flex-col">
      <span
        class="font-mono text-[10px] tracking-[0.14em]"
        :class="over ? 'text-gold-text' : 'text-ink-dim'"
      >{{ over ? 'ÜBERZOGEN' : 'ENDE IN' }}</span>
      <span
        class="font-mono text-[24px] font-medium leading-tight tabular-nums"
        :class="over ? 'text-gold-text' : 'text-ink'"
        data-testid="mission-clock-value"
      >{{ value }}</span>
      <span class="text-[11px] text-ink-muted">{{ note }}</span>
    </div>
    <EuButton
      v-if="over && canEnd"
      size="s"
      variant="primary"
      data-testid="mission-clock-end"
      @click="$emit('end')"
    >
      Beenden
    </EuButton>
  </div>
</template>
