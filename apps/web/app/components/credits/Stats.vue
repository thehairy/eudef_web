<script setup lang="ts">
import { formatCredits } from '@eudef/domain'

/*
 * Adminpanel › Shop › Credits, Reiter Statistik (nur Superuser): Credits im Umlauf, Mittelwert und Median je Konto,
 * Zu- und Abfluss je Quelle und Monat (12 Monate). Meistgekaufte Produkte und Verläufe folgen mit dem Katalog.
 */
const { data, error } = await useFetch('/api/admin/credits/stats')

const MONTHS = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez']
const monthLabel = (m: string) => `${MONTHS[Number(m.slice(5)) - 1]} ${m.slice(2, 4)}`
const num = (n: number) => n.toLocaleString('de-DE', { maximumFractionDigits: 1 })
/** Nur Monate ab dem ersten mit Buchungen zeigen (sonst lauter Nullen vor dem Start) */
const firstUsed = computed(() => {
  const t = data.value?.totals ?? []
  const i = t.findIndex(x => x.inflow || x.outflow)
  return i < 0 ? Math.max(0, t.length - 1) : i
})
const months = computed(() => (data.value?.months ?? []).slice(firstUsed.value))
const cell = (list: { inflow: number, outflow: number }[], i: number) => list[firstUsed.value + i]!
const maxFlow = computed(() => Math.max(1, ...(data.value?.totals ?? []).map(t => Math.max(t.inflow, t.outflow))))
</script>

<template>
  <div class="flex max-w-[1100px] flex-col gap-5">
    <EuNotice
      v-if="error"
      variant="danger"
      title="Nicht geladen"
    >
      {{ error.message }}
    </EuNotice>
    <template v-else-if="data">
      <EuStats data-testid="credits-stats">
        <EuStat
          label="Im Umlauf"
          :value="formatCredits(data.total)"
          :sub="`${data.currency} auf ${data.accounts} Konten`"
          data-testid="credits-stats-total"
        />
        <EuStat
          label="Mittelwert"
          :value="num(data.mean)"
          sub="je Konto"
        />
        <EuStat
          label="Median"
          :value="num(data.median)"
          sub="je Konto"
          data-testid="credits-stats-median"
        />
        <EuStat
          label="Vorgemerkt"
          :value="formatCredits(data.held)"
          :sub="`${data.negative} Konten im Minus`"
        />
      </EuStats>

      <EuCard>
        <EuCardHead><EuLabel>ZU- UND ABFLUSS JE MONAT</EuLabel></EuCardHead>
        <p
          v-if="!data.sources.length"
          class="m-0 p-5 text-[14px] text-ink-muted"
          data-testid="credits-stats-empty"
        >
          Noch keine Buchungen in den letzten 12 Monaten.
        </p>
        <div
          v-else
          class="overflow-x-auto"
        >
          <table class="w-full border-collapse text-[13px]">
            <thead>
              <tr class="text-left font-mono text-[10px] tracking-[0.12em] text-ink-muted uppercase">
                <th class="sticky left-0 bg-surface-200 px-5 py-2.5 font-medium">
                  Quelle
                </th>
                <th
                  v-for="m in months"
                  :key="m"
                  class="px-3 py-2.5 text-right font-medium whitespace-nowrap"
                >
                  {{ monthLabel(m) }}
                </th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="src in data.sources"
                :key="src.key"
                class="border-t border-line"
                data-testid="credits-stats-source"
              >
                <td class="sticky left-0 bg-surface-200 px-5 py-2 font-semibold whitespace-nowrap">
                  {{ src.label }}
                </td>
                <td
                  v-for="(m, i) in months"
                  :key="m"
                  class="px-3 py-2 text-right font-mono tabular-nums whitespace-nowrap"
                >
                  <span
                    v-if="cell(src.months, i).inflow"
                    class="text-accent-text"
                  >+{{ formatCredits(cell(src.months, i).inflow) }}</span>
                  <span
                    v-if="cell(src.months, i).inflow && cell(src.months, i).outflow"
                    class="text-ink-dim"
                  > / </span>
                  <span
                    v-if="cell(src.months, i).outflow"
                    class="text-danger-text"
                  >−{{ formatCredits(cell(src.months, i).outflow) }}</span>
                  <span
                    v-if="!cell(src.months, i).inflow && !cell(src.months, i).outflow"
                    class="text-ink-dim"
                  >·</span>
                </td>
              </tr>
              <tr class="border-t-2 border-line">
                <td class="sticky left-0 bg-surface-200 px-5 py-2 font-semibold">
                  Summe
                </td>
                <td
                  v-for="(m, i) in months"
                  :key="m"
                  class="px-3 py-2 align-bottom"
                >
                  <div class="flex flex-col items-end gap-1 font-mono text-[12px] tabular-nums">
                    <span class="text-accent-text">+{{ formatCredits(cell(data.totals, i).inflow) }}</span>
                    <span class="text-danger-text">−{{ formatCredits(cell(data.totals, i).outflow) }}</span>
                    <div
                      class="flex h-8 items-end gap-0.5"
                      :title="`Zufluss ${formatCredits(cell(data.totals, i).inflow)}, Abfluss ${formatCredits(cell(data.totals, i).outflow)}`"
                    >
                      <div
                        class="w-2 rounded-t-[2px] bg-accent"
                        :style="{ height: `${Math.round((cell(data.totals, i).inflow / maxFlow) * 100)}%` }"
                      />
                      <div
                        class="w-2 rounded-t-[2px] bg-danger"
                        :style="{ height: `${Math.round((cell(data.totals, i).outflow / maxFlow) * 100)}%` }"
                      />
                    </div>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </EuCard>

      <EuCard v-if="data.top.length">
        <EuCardHead><EuLabel>HÖCHSTE KONTOSTÄNDE</EuLabel></EuCardHead>
        <ol class="m-0 flex list-none flex-col p-0">
          <li
            v-for="(t, i) in data.top"
            :key="t.memberId"
            class="flex justify-between gap-3 border-t border-line px-5 py-2 text-[13px] first:border-t-0"
          >
            <span><span class="mr-2 font-mono text-ink-dim">{{ i + 1 }}.</span>{{ t.callsign }}</span>
            <span class="font-mono tabular-nums">{{ formatCredits(t.balance) }}</span>
          </li>
        </ol>
      </EuCard>
    </template>
  </div>
</template>
