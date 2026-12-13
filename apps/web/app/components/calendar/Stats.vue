<script setup lang="ts">
/*
 * 02.3 Kalender, Statistik je Hauptzeus (Wunsch thehairy 13.12.2026, sichtbar mit „Missionen erstellen“): wer wie
 * viele Missionen gemacht und vorgeplant hat. Jahr wählbar; der Missionstyp-Filter der Seite gilt mit.
 */
import { PLAN_STAT_COLUMNS, type PlanStatItem, planStats } from '@eudef/domain'

const props = defineProps<{ items: PlanStatItem[], today: string }>()
const years = computed(() => [...new Set([props.today.slice(0, 4), ...props.items.map(i => i.day.slice(0, 4))])].sort().reverse())
const year = ref(props.today.slice(0, 4))
const rows = computed(() => planStats(props.items.filter(i => year.value === 'all' || i.day.startsWith(year.value))))
const sum = computed(() => {
  const s: Record<string, number> = {}
  for (const c of PLAN_STAT_COLUMNS) s[c.key] = rows.value.reduce((n, r) => n + r[c.key], 0)
  return s
})
const TONE: Record<string, string> = { done: 'text-ok-text', aborted: 'text-danger-text', cancelled: 'text-danger-text', noMission: 'text-accent-text' }
</script>

<template>
  <div
    class="flex flex-col gap-3"
    data-testid="cal-stats"
  >
    <div class="flex flex-wrap items-end gap-3">
      <EuField
        label="Jahr"
        class="w-[140px]"
      >
        <EuInput
          v-model="year"
          as="select"
          data-testid="cal-stats-year"
        >
          <option
            v-for="y in years"
            :key="y"
            :value="y"
          >
            {{ y }}
          </option>
          <option value="all">
            Alle Jahre
          </option>
        </EuInput>
      </EuField>
      <p class="m-0 max-w-[720px] pb-2 text-[12.5px] text-ink-muted">
        Je Hauptzeus (verantwortlich). „Ohne Mission“: genehmigt, aber nie als Mission angelegt. „Als Bauer“ zählt Einträge,
        bei denen die Person Missionsbauer, aber nicht Hauptzeus war.
      </p>
    </div>
    <EuCard class="overflow-auto">
      <table class="w-full border-collapse text-[13px]">
        <thead>
          <tr>
            <th class="border-b border-line bg-surface-100 px-2.5 py-2.5 text-left font-mono text-[10.5px] font-medium tracking-[0.1em] text-ink-dim uppercase">
              Hauptzeus
            </th>
            <th
              v-for="c in PLAN_STAT_COLUMNS"
              :key="c.key"
              class="border-b border-line bg-surface-100 px-2.5 py-2.5 text-right font-mono text-[10.5px] font-medium tracking-[0.1em] whitespace-nowrap text-ink-dim uppercase"
            >
              {{ c.label }}
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="r in rows"
            :key="r.name"
            :data-testid="`cal-stats-row-${r.name}`"
          >
            <td class="border-b border-line px-2.5 py-2.25 font-semibold">
              {{ r.name }}
            </td>
            <td
              v-for="c in PLAN_STAT_COLUMNS"
              :key="c.key"
              class="border-b border-line px-2.5 py-2.25 text-right font-mono"
              :class="r[c.key] ? TONE[c.key] ?? 'text-ink' : 'text-ink-dim'"
            >
              {{ r[c.key] || '·' }}
            </td>
          </tr>
          <tr v-if="!rows.length">
            <td
              :colspan="PLAN_STAT_COLUMNS.length + 1"
              class="px-2.5 py-4 text-ink-muted"
            >
              Für diese Auswahl gibt es noch nichts zu zählen.
            </td>
          </tr>
          <tr v-else>
            <td class="px-2.5 py-2.25 font-mono text-[11px] tracking-[0.1em] text-ink-dim uppercase">
              Summe
            </td>
            <td
              v-for="c in PLAN_STAT_COLUMNS"
              :key="c.key"
              class="px-2.5 py-2.25 text-right font-mono text-ink-muted"
            >
              {{ sum[c.key] }}
            </td>
          </tr>
        </tbody>
      </table>
    </EuCard>
  </div>
</template>
