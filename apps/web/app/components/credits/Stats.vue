<script setup lang="ts">
import { formatCredits } from '@eudef/domain'
import { fmtWhen } from '~/utils/format'

/*
 * Adminpanel › Shop › Credits, Reiter Statistik (nur Superuser): Credits im Umlauf, Mittelwert und Median je Konto,
 * Zu- und Abfluss je Quelle und Monat (12 Monate). Seit Paket 6 erweitert: Quellen und Senken, Verteilung der
 * Kontostände, Inflationsindex je Monatsabschluss, meistgekaufte Produkte, Umsatz nach Bereich, Preisänderungen.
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

/* Paket 6: erweiterte Statistik */
const flowSums = computed(() => (data.value?.sources ?? []).map(src => ({
  key: src.key,
  label: src.label,
  inflow: src.months.reduce((a, m) => a + m.inflow, 0),
  outflow: src.months.reduce((a, m) => a + m.outflow, 0),
})))
const inSources = computed(() => flowSums.value.filter(f => f.inflow > 0).sort((a, b) => b.inflow - a.inflow))
const sinks = computed(() => flowSums.value.filter(f => f.outflow > 0).sort((a, b) => b.outflow - a.outflow))
const inTotal = computed(() => inSources.value.reduce((a, f) => a + f.inflow, 0))
const outTotal = computed(() => sinks.value.reduce((a, f) => a + f.outflow, 0))
const maxSide = computed(() => Math.max(1, ...inSources.value.map(f => f.inflow), ...sinks.value.map(f => f.outflow)))
const maxBucket = computed(() => Math.max(1, ...(data.value?.extra.distribution.buckets ?? []).map(b => b.n)))
const history = computed(() => data.value?.extra.index.history ?? [])
/** Index-Achse: von 0 bis zum größten Wert (mindestens 150), damit die Linie bei 100 immer sichtbar ist */
const indexMax = computed(() => Math.max(150, ...history.value.map(h => h.index ?? 0), data.value?.extra.index.live ?? 0))
const pct = (x: number) => `${Math.round(x * 100)} %`
const SOURCE_TEXT = { manual: 'von Hand', auto: 'Automatik', suggestion: 'Vorschlag' } as Record<string, string>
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

      <EuCard data-testid="credits-stats-flows">
        <EuCardHead><EuLabel>QUELLEN UND SENKEN · 12 MONATE</EuLabel></EuCardHead>
        <div class="grid gap-6 px-5 py-4 md:grid-cols-2">
          <div
            v-for="side in [{ key: 'in', title: 'Quellen', list: inSources, total: inTotal }, { key: 'out', title: 'Senken', list: sinks, total: outTotal }]"
            :key="side.key"
            class="flex flex-col gap-2"
          >
            <div class="flex items-baseline justify-between text-[13px]">
              <b class="font-semibold text-ink">{{ side.title }}</b>
              <span class="font-mono tabular-nums text-ink-muted">{{ side.total ? (side.key === 'in' ? '+' : '−') : '' }}{{ formatCredits(side.total) }}</span>
            </div>
            <p
              v-if="!side.list.length"
              class="m-0 text-[13px] text-ink-dim"
            >
              keine
            </p>
            <div
              v-for="f in side.list"
              :key="f.key"
              class="grid grid-cols-[minmax(0,9rem)_1fr_auto] items-center gap-3 text-[13px]"
              :title="`${f.label}: ${side.key === 'in' ? '+' : '−'}${formatCredits(side.key === 'in' ? f.inflow : f.outflow)} (${side.total ? Math.round(((side.key === 'in' ? f.inflow : f.outflow) / side.total) * 100) : 0} %)`"
              :data-testid="`credits-stats-${side.key}`"
            >
              <span class="truncate text-ink-soft">{{ f.label }}</span>
              <div class="h-2 rounded-[2px] bg-line">
                <div
                  class="h-2 rounded-[2px]"
                  :class="side.key === 'in' ? 'bg-accent' : 'bg-danger'"
                  :style="{ width: `${Math.max(2, Math.round(((side.key === 'in' ? f.inflow : f.outflow) / maxSide) * 100))}%` }"
                />
              </div>
              <span class="font-mono tabular-nums text-ink">{{ formatCredits(side.key === 'in' ? f.inflow : f.outflow) }}</span>
            </div>
          </div>
        </div>
        <p
          v-if="inTotal"
          class="m-0 border-t border-line px-5 py-3 text-[13px] text-ink-muted"
          data-testid="credits-stats-cover"
        >
          Senken decken {{ Math.round((outTotal / inTotal) * 100) }} % der Quellen. Darunter wächst der Umlauf, darüber schrumpft er.
        </p>
      </EuCard>

      <div class="grid gap-5 md:grid-cols-2">
        <EuCard data-testid="credits-stats-distribution">
          <EuCardHead><EuLabel>VERTEILUNG DER KONTOSTÄNDE</EuLabel></EuCardHead>
          <div class="flex flex-col gap-1.5 px-5 py-4">
            <div
              v-for="b in data.extra.distribution.buckets"
              :key="b.label"
              class="grid grid-cols-[6.5rem_1fr_2.5rem] items-center gap-3 text-[13px]"
              :title="`${b.label}: ${b.n} Konten`"
            >
              <span class="font-mono text-ink-soft tabular-nums">{{ b.label }}</span>
              <div class="h-3 rounded-[2px] bg-line">
                <div
                  v-if="b.n"
                  class="h-3 rounded-[2px] bg-accent"
                  :style="{ width: `${Math.max(3, Math.round((b.n / maxBucket) * 100))}%` }"
                />
              </div>
              <span class="text-right font-mono text-ink tabular-nums">{{ b.n }}</span>
            </div>
          </div>
          <p class="m-0 border-t border-line px-5 py-3 text-[13px] text-ink-muted">
            Die reichsten 10 % halten <b
              class="text-ink"
              data-testid="credits-stats-top10"
            >{{ pct(data.extra.distribution.top10Share) }}</b> der {{ data.currency }}.
            Gini {{ num(data.extra.distribution.gini) }} (0 = alle gleich, 1 = einer hat alles).
          </p>
        </EuCard>

        <EuCard data-testid="credits-stats-index">
          <EuCardHead>
            <EuLabel>INFLATIONSINDEX</EuLabel>
            <span
              v-if="data.extra.index.live != null"
              class="font-mono text-[13px] text-ink"
            >jetzt {{ num(data.extra.index.live) }}</span>
          </EuCardHead>
          <p
            v-if="!data.extra.index.product"
            class="m-0 px-5 py-4 text-[14px] text-ink-muted"
          >
            Kein Bezugs-Item gewählt (Reiter Regler).
          </p>
          <template v-else>
            <p class="m-0 px-5 pt-3 text-[13px] text-ink-muted">
              Bezugs-Item {{ data.extra.index.product.name }} ({{ formatCredits(data.extra.index.product.price) }} {{ data.currency }}),
              Kaufkraft je Konto {{ data.extra.index.power != null ? `${num(data.extra.index.power)}×` : '–' }}. 100 = wie bei der Basis.
            </p>
            <p
              v-if="!history.length"
              class="m-0 px-5 py-4 text-[13px] text-ink-dim"
            >
              Der Verlauf beginnt mit dem ersten Monatsabschluss.
            </p>
            <div
              v-else
              class="px-5 pt-3 pb-4"
            >
              <div class="relative ml-8 flex h-28 items-end gap-1.5 border-b border-line">
                <div
                  class="pointer-events-none absolute inset-x-0 z-10 border-t border-dashed border-ink"
                  :style="{ bottom: `${(100 / indexMax) * 100}%` }"
                >
                  <span class="absolute -top-2 -left-8 font-mono text-[10px] leading-none text-ink-muted">100</span>
                </div>
                <div
                  v-for="h in history"
                  :key="h.period"
                  class="flex h-full flex-1 items-end"
                  :title="`${h.label}: Index ${h.index != null ? num(h.index) : '–'}, Umlauf ${formatCredits(h.total)} auf ${h.accounts} Konten`"
                  data-testid="credits-stats-index-bar"
                >
                  <div
                    v-if="h.index != null"
                    class="w-full rounded-t-[4px] bg-accent"
                    :style="{ height: `${Math.max(2, Math.round((h.index / indexMax) * 100))}%` }"
                  />
                </div>
              </div>
              <div class="mt-1 ml-8 flex gap-1.5 font-mono text-[10px] text-ink-dim">
                <span
                  v-for="h in history"
                  :key="h.period"
                  class="flex-1 text-center"
                >{{ monthLabel(h.period) }}</span>
              </div>
              <div class="mt-0.5 ml-8 flex gap-1.5 font-mono text-[11px] text-ink tabular-nums">
                <span
                  v-for="h in history"
                  :key="h.period"
                  class="flex-1 text-center"
                >{{ h.index != null ? num(h.index) : '–' }}</span>
              </div>
            </div>
          </template>
        </EuCard>
      </div>

      <EuCard data-testid="credits-stats-turnover">
        <EuCardHead><EuLabel>UMSATZ · 12 MONATE</EuLabel></EuCardHead>
        <EuStats min="280px">
          <EuStat
            label="Katalog"
            :value="formatCredits(data.extra.turnover.catalog.credits)"
            :sub="`${data.extra.turnover.catalog.n} Käufe`"
            data-testid="credits-stats-catalog"
          />
          <EuStat
            label="Individuell"
            :value="formatCredits(data.extra.turnover.custom.paid)"
            :sub="`${data.extra.turnover.custom.n} freigeschaltet`"
          />
          <EuStat
            label="Dienstleistungen"
            :value="formatCredits(data.extra.turnover.service.paid)"
            :sub="`${data.extra.turnover.service.n} erledigt`"
          />
          <EuStat
            label="Marktplatz"
            :value="formatCredits(data.extra.turnover.market.paid)"
            :sub="`${data.extra.turnover.market.n} Aufträge, Gebühr ${formatCredits(data.extra.turnover.market.fee)}, ${data.extra.turnover.market.disputes} Streitfälle`"
          />
          <EuStat
            label="Geschenke"
            :value="formatCredits(data.extra.turnover.giftCredits.amount + data.extra.turnover.giftItems.amount)"
            :sub="`${data.extra.turnover.giftCredits.n}× ${data.currency}, ${data.extra.turnover.giftItems.n}× Items, Gebühr ${formatCredits(data.extra.turnover.giftCredits.fee)}`"
          />
          <EuStat
            label="Gutscheine"
            :value="formatCredits(data.extra.turnover.coupons.amount)"
            :sub="`${data.extra.turnover.coupons.n} eingelöst (Ersparnis)`"
          />
        </EuStats>
      </EuCard>

      <div class="grid gap-5 md:grid-cols-2">
        <EuCard data-testid="credits-stats-products">
          <EuCardHead><EuLabel>MEISTGEKAUFT · 12 MONATE</EuLabel></EuCardHead>
          <p
            v-if="!data.extra.topProducts.length"
            class="m-0 px-5 py-4 text-[14px] text-ink-muted"
          >
            Noch keine Käufe.
          </p>
          <ol
            v-else
            class="m-0 flex list-none flex-col p-0"
          >
            <li
              v-for="(p, i) in data.extra.topProducts"
              :key="`${p.productId}-${p.name}`"
              class="flex justify-between gap-3 border-t border-line px-5 py-2 text-[13px] first:border-t-0"
              data-testid="credits-stats-product"
            >
              <span class="min-w-0 truncate"><span class="mr-2 font-mono text-ink-dim">{{ i + 1 }}.</span>{{ p.name }}</span>
              <span class="font-mono whitespace-nowrap tabular-nums"><span class="text-ink-muted">{{ p.n }}×</span> {{ formatCredits(p.credits) }}</span>
            </li>
          </ol>
        </EuCard>

        <EuCard data-testid="credits-stats-prices">
          <EuCardHead><EuLabel>PREISÄNDERUNGEN</EuLabel></EuCardHead>
          <p
            v-if="!data.extra.priceChanges.length"
            class="m-0 px-5 py-4 text-[14px] text-ink-muted"
          >
            Noch keine Preisänderung.
          </p>
          <ul
            v-else
            class="m-0 flex list-none flex-col p-0"
          >
            <li
              v-for="c in data.extra.priceChanges"
              :key="c.id"
              class="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 border-t border-line px-5 py-2 text-[13px] first:border-t-0"
              data-testid="credits-stats-price"
            >
              <span class="min-w-0 truncate">{{ c.name }}</span>
              <span class="font-mono whitespace-nowrap tabular-nums">
                {{ formatCredits(c.oldPrice) }} → <b :class="c.newPrice > c.oldPrice ? 'text-danger-text' : 'text-accent-text'">{{ formatCredits(c.newPrice) }}</b>
              </span>
              <span class="w-full text-[12px] text-ink-dim">
                {{ fmtWhen(c.at) }} · {{ SOURCE_TEXT[c.source] ?? c.source }}{{ c.by ? ` · ${c.by}` : '' }}{{ c.index != null ? ` · Index ${num(c.index)}` : '' }}
              </span>
            </li>
          </ul>
        </EuCard>
      </div>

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
