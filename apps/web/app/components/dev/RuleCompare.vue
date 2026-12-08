<script setup lang="ts">
/*
 * 10 Rechenregeln: Vergleich einer Regel je Person. Links die Version, die zählt, rechts die Vergleichsversion
 * (Schatten bzw. Rückfall). Standard: nur Personen mit Abweichung; Umschalter „Alle“ zeigt alle aktiven Mitglieder.
 */
import { fmtHours } from '@eudef/domain'

interface Row {
  id: number
  callsign: string
  rank: string
  changed: boolean
  operation: { a: number, b: number }
  training: { a: number, b: number }
  promotion: { a: string, b: string, changed: boolean }
  areas: { code: string, name: string, color: string, field: 'operation' | 'training' | 'held', a: number, b: number }[]
  reqs: { tag: string, a: string, b: string, metA: boolean, metB: boolean }[]
  careers: { onlyA: string[], onlyB: string[] }
  grants: string[]
  reports: string[]
}

const props = defineProps<{
  comparison: { a: string, b: string, members: number, changed: number, rows: Row[] }
  /** „Schatten“ oder „Rückfall“ */
  role: string
}>()

const all = ref(false)
const q = ref('')
const rows = computed(() => {
  const needle = q.value.trim().toLowerCase()
  return props.comparison.rows.filter(r => (all.value || r.changed) && (!needle || r.callsign.toLowerCase().includes(needle)))
})
const FIELD = { operation: 'Einsatz', training: 'Ausbildung', held: 'zurückgeh.' } as const
const h = (n: number) => fmtHours(n)
const diff = (x: { a: number, b: number }) => Math.abs(x.a - x.b) >= 0.005
</script>

<template>
  <div
    class="flex flex-col"
    data-testid="rule-compare"
  >
    <div class="flex flex-wrap items-center gap-3 border-t border-line px-5 py-3">
      <div
        class="inline-flex overflow-hidden rounded-xs border border-line-control"
        role="group"
        aria-label="Welche Personen"
      >
        <button
          v-for="opt in [false, true]"
          :key="String(opt)"
          type="button"
          class="cursor-pointer border-0 border-l border-line-control bg-transparent px-2.75 py-1.75 text-[12px] font-semibold whitespace-nowrap text-ink-muted first:border-l-0 hover:text-ink aria-pressed:bg-surface-300 aria-pressed:text-ink"
          :aria-pressed="all === opt"
          :data-testid="opt ? 'rule-compare-all' : 'rule-compare-changed'"
          @click="all = opt"
        >
          {{ opt ? `Alle (${comparison.members})` : `Abweichungen (${comparison.changed})` }}
        </button>
      </div>
      <EuInput
        v-model="q"
        class="w-[220px]"
        placeholder="Callsign suchen …"
        aria-label="Callsign suchen"
      />
    </div>
    <p
      v-if="!rows.length"
      class="m-0 border-t border-line px-5 py-4 text-[13px] text-ink-muted"
      data-testid="rule-compare-empty"
    >
      {{ comparison.changed || all ? 'Niemand gefunden.' : `Keine Abweichung: Version ${comparison.b} rechnet für alle ${comparison.members} Mitglieder dasselbe.` }}
    </p>
    <div
      v-else
      class="relative grid grid-cols-[minmax(0,1fr)] overflow-x-auto border-t border-line"
    >
      <table class="w-full min-w-[860px] border-collapse text-[13px]">
        <thead>
          <tr class="text-left font-mono text-[11px] tracking-[0.08em] text-ink-dim uppercase">
            <th
              class="px-5 py-2 font-normal"
              rowspan="2"
            >
              Person
            </th>
            <th
              class="px-2 pt-2 font-normal"
              colspan="2"
            >
              Einsatzzeit
            </th>
            <th
              class="px-2 pt-2 font-normal"
              colspan="2"
            >
              Ausbildungszeit
            </th>
            <th
              class="px-2 pt-2 font-normal"
              colspan="2"
            >
              Beförderung
            </th>
            <th
              class="px-5 py-2 font-normal"
              rowspan="2"
            >
              Abweichungen
            </th>
          </tr>
          <tr class="text-left font-mono text-[10px] tracking-[0.08em] text-ink-dim uppercase">
            <template
              v-for="n in 3"
              :key="n"
            >
              <th class="px-2 pb-2 font-normal">
                V{{ comparison.a }} zählt
              </th>
              <th class="px-2 pb-2 font-normal">
                V{{ comparison.b }} {{ role }}
              </th>
            </template>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="r in rows"
            :key="r.id"
            class="border-t border-line align-top"
            :data-member="r.callsign"
            :data-changed="r.changed"
            data-testid="rule-compare-row"
          >
            <td class="px-5 py-2.5 whitespace-nowrap">
              <NuxtLink
                :to="`/portal/mitglieder/${r.id}`"
                class="font-semibold text-ink"
              >{{ r.callsign }}</NuxtLink>
              <span class="ml-1.5 text-[12px] text-ink-dim">{{ r.rank }}</span>
            </td>
            <td class="px-2 py-2.5 font-mono whitespace-nowrap text-ink-soft">
              {{ h(r.operation.a) }}
            </td>
            <td
              class="px-2 py-2.5 font-mono whitespace-nowrap"
              :class="diff(r.operation) ? 'text-warn-text' : 'text-ink-dim'"
            >
              {{ h(r.operation.b) }}
            </td>
            <td class="px-2 py-2.5 font-mono whitespace-nowrap text-ink-soft">
              {{ h(r.training.a) }}
            </td>
            <td
              class="px-2 py-2.5 font-mono whitespace-nowrap"
              :class="diff(r.training) ? 'text-warn-text' : 'text-ink-dim'"
            >
              {{ h(r.training.b) }}
            </td>
            <td class="px-2 py-2.5">
              <EuChip size="s">
                {{ r.promotion.a }}
              </EuChip>
            </td>
            <td class="px-2 py-2.5">
              <EuChip
                size="s"
                :variant="r.promotion.changed ? 'reserve' : 'dim'"
                data-testid="rule-compare-promotion"
              >
                {{ r.promotion.b }}
              </EuChip>
            </td>
            <td class="px-5 py-2.5">
              <div class="flex flex-wrap gap-1.5">
                <span
                  v-for="(d, i) in r.areas"
                  :key="`a${i}`"
                  class="inline-flex items-center gap-1 rounded-xs border border-line-strong px-1.5 py-px text-[12px] text-ink-soft"
                  :title="`${d.name}, ${FIELD[d.field]}`"
                  data-testid="rule-compare-area"
                >
                  <span
                    class="size-2 rounded-full"
                    :style="{ background: d.color }"
                  />
                  {{ d.code }} {{ FIELD[d.field] }} {{ h(d.a) }} <EuGlyph name="arrow-right" /> {{ h(d.b) }}
                </span>
                <span
                  v-for="(d, i) in r.reqs"
                  :key="`r${i}`"
                  class="inline-flex items-center gap-1 rounded-xs border border-line-strong px-1.5 py-px text-[12px] text-ink-soft"
                  data-testid="rule-compare-req"
                >
                  {{ d.a }} <EuGlyph name="arrow-right" /> {{ d.b }}
                </span>
                <span
                  v-for="c in r.careers.onlyB"
                  :key="`cb${c}`"
                  class="rounded-xs border border-line-strong px-1.5 py-px text-[12px] text-ink-soft"
                >wechselbereit: {{ c }}</span>
                <span
                  v-for="c in r.careers.onlyA"
                  :key="`ca${c}`"
                  class="rounded-xs border border-line-strong px-1.5 py-px text-[12px] text-ink-dim line-through"
                >wechselbereit: {{ c }}</span>
                <EuChip
                  v-for="g in r.grants"
                  :key="`g${g}`"
                  size="s"
                  variant="pending"
                  data-testid="rule-compare-grant"
                >
                  Freigabe {{ g }}
                </EuChip>
                <EuChip
                  v-for="x in r.reports"
                  :key="`l${x}`"
                  size="s"
                  variant="pending"
                  data-testid="rule-compare-report"
                >
                  LMS {{ x }}
                </EuChip>
                <span
                  v-if="!r.changed"
                  class="text-[12px] text-ink-dim"
                >gleich</span>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
