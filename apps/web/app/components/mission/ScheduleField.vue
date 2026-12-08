<script setup lang="ts">
/**
 * „Ablauf des Abends“ in den Eckdaten einer Mission: Standard aus der Landingpage (06.10, Baustein „Nächste Einsätze“)
 * oder ein eigener Ablauf nur für diese Mission. Zeitpunkte relativ zu Beginn/Ende, daneben die Uhrzeit zur Kontrolle.
 * Erscheint in der Gastansicht (/einsatz/<id>).
 */
import { parseLandingOffset, SCHEDULE_MAX, type ScheduleStep } from '@eudef/domain'

const model = defineModel<ScheduleStep[] | null>({ required: true })
const props = defineProps<{ defaults: readonly ScheduleStep[], start: string, end: string }>()

const own = computed({
  get: () => model.value !== null,
  set: (v: boolean) => (model.value = v ? props.defaults.map(x => ({ ...x })) : null),
})
const shown = computed(() => model.value ?? props.defaults)

const minutes = (hhmm: string) => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm)
  return m ? Number(m[1]) * 60 + Number(m[2]) : null
}
/** Uhrzeit eines Schritts aus Beginn/Ende der Eckdaten, z. B. „18:30“; über Mitternacht weiter gezählt */
function clock(at: string): string {
  const o = parseLandingOffset(at)
  const s = minutes(props.start)
  let e = minutes(props.end)
  if (!o || s === null || e === null) return '–'
  if (e <= s) e += 24 * 60
  const t = (((o.anchor === 'end' ? e : s) + o.minutes) % 1440 + 1440) % 1440
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`
}
function add() {
  if (model.value && model.value.length < SCHEDULE_MAX) model.value.push({ at: '', title: '', text: '' })
}
</script>

<template>
  <div
    class="flex flex-col gap-3"
    data-testid="schedule-field"
  >
    <div class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
      <EuLabel>ABLAUF DES ABENDS · GASTANSICHT</EuLabel>
      <EuCheckLabel
        v-model="own"
        data-testid="schedule-own"
      >
        Eigener Ablauf für diese Mission
      </EuCheckLabel>
    </div>

    <ol
      v-if="!own"
      class="m-0 flex list-none flex-wrap gap-x-5 gap-y-1 p-0 text-[13px] text-ink-muted"
      data-testid="schedule-default"
    >
      <li
        v-for="(x, i) in shown"
        :key="i"
      >
        <span class="font-mono text-ink-soft">{{ clock(x.at) }}</span> {{ x.title }}
      </li>
      <li v-if="!shown.length">
        Kein Standard-Ablauf eingestellt (Landingpage › Nächste Einsätze).
      </li>
    </ol>

    <template v-else-if="model">
      <div
        v-for="(x, i) in model"
        :key="i"
        class="grid grid-cols-[110px_56px_minmax(0,1fr)_minmax(0,1.6fr)_auto] items-center gap-2 max-md:grid-cols-[110px_56px_minmax(0,1fr)_auto]"
        data-testid="schedule-step"
      >
        <EuInput
          v-model="x.at"
          size="s"
          maxlength="12"
          :aria-label="`Zeitpunkt Schritt ${i + 1}`"
          :aria-invalid="(!!x.at && !parseLandingOffset(x.at)) || undefined"
          placeholder="-30, 0, Ende"
        />
        <span class="font-mono text-[13px] text-ink-soft">{{ clock(x.at) }}</span>
        <EuInput
          v-model="x.title"
          size="s"
          maxlength="30"
          :aria-label="`Titel Schritt ${i + 1}`"
          placeholder="Titel"
        />
        <EuInput
          v-model="x.text"
          size="s"
          maxlength="90"
          class="max-md:col-span-3 max-md:col-start-1 max-md:row-start-2"
          :aria-label="`Text Schritt ${i + 1}`"
          placeholder="Kurzer Text (optional)"
        />
        <EuButton
          size="s"
          variant="ghost"
          :aria-label="`Schritt ${i + 1} entfernen`"
          @click="model.splice(i, 1)"
        >
          <EuGlyph name="x" />
        </EuButton>
      </div>
      <div class="flex flex-wrap items-center gap-3">
        <EuButton
          size="s"
          :disabled="model.length >= SCHEDULE_MAX"
          data-testid="schedule-add"
          @click="add"
        >
          + Schritt
        </EuButton>
        <span class="text-[12px] text-ink-dim">Minuten zum Beginn (-30, 0, +15) oder „Ende“, „Ende+10“.</span>
      </div>
    </template>
  </div>
</template>
