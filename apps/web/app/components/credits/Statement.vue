<script setup lang="ts">
import { creditSourceLabel, formatCredits, formatGermanDate } from '@eudef/domain'
import { apiError, fmtWhen } from '~/utils/format'

/*
 * Kontoauszug (Punkteshop): verfügbar, Kontostand und Vormerkungen, darunter offene Vormerkungen und die Buchungen
 * (neueste zuerst, 50 je Seite, nach Quelle filterbar). Festgeld steht als eigene Kachel und als Zeilen „Festgeld angelegt“. `url` ist der eigene Auszug (/api/credits/statement) oder im
 * Adminpanel der einer Person.
 */
const props = defineProps<{ url: string }>()

interface Statement {
  summary: { currency: string, enabled: boolean, account: boolean, balance: number, held: number, available: number }
  entries: { id: number, amount: number, source: string, note: string, reason: string, operationId: number | null, title: string | null, by: string | null, at: string }[]
  total: number
  page: number
  pageSize: number
  holds: { id: number, kind: string, ref: string, amount: number, note: string, at: string }[]
  /** Offen angelegtes Festgeld (steckt in summary.held) und Zeilen „Festgeld angelegt“ dieser Seite */
  deposit: number
  depositOpen: number
  depositCount: number
  starts: { id: number, amount: number, days: number, pct: number, dueOn: string, at: string }[]
  sources: string[]
}

const page = ref(1)
const source = ref('')
const query = computed(() => ({ page: page.value, quelle: source.value || undefined }))
watch(source, () => (page.value = 1))
const { data, error } = await useFetch<Statement>(() => props.url, { query, watch: [query] })
const pages = computed(() => (data.value ? Math.max(1, Math.ceil(data.value.total / data.value.pageSize)) : 1))
const cur = computed(() => data.value?.summary.currency ?? 'Credits')
const HOLD_KIND: Record<string, string> = { slot: 'Slot-Pfand', purchase: 'Kauf', request: 'Anfrage', gift: 'Geschenk' }
const own = computed(() => props.url === '/api/credits/statement')
const pct = (n: number) => n.toLocaleString('de-DE', { maximumFractionDigits: 1 })
type Row = { key: string, at: string, entry?: Statement['entries'][number], start?: Statement['starts'][number] }
/** Buchungen und „Festgeld angelegt“ (keine Buchung) nach Zeit gemischt, neueste zuerst */
const rows = computed<Row[]>(() => {
  const d = data.value
  if (!d) return []
  const list: Row[] = [
    ...d.entries.map(e => ({ key: `e${e.id}`, at: e.at, entry: e })),
    ...d.starts.map(x => ({ key: `d${x.id}`, at: x.at, start: x })),
  ]
  return list.sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
})
const shown = computed(() => (data.value ? data.value.total + (!source.value || source.value === 'deposit' ? data.value.depositCount : 0) : 0))
</script>

<template>
  <div class="flex flex-col gap-4">
    <EuNotice
      v-if="error"
      variant="danger"
      title="Kontoauszug nicht lesbar"
    >
      {{ apiError(error).message }}
    </EuNotice>
    <template v-else-if="data">
      <EuNotice
        v-if="!data.summary.account"
        variant="info"
        title="Noch kein Konto"
        data-testid="credits-no-account"
      >
        Ein {{ cur }}-Konto gibt es ab dem Rang, der unter Adminpanel › Shop › Credits eingestellt ist. Es startet bei 0; was vorher war, zählt nicht.
      </EuNotice>
      <div class="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-px overflow-hidden rounded-md border border-line bg-line">
        <EuStat
          label="Verfügbar"
          :sub="cur"
          data-testid="credits-available"
        >
          <span :class="data.summary.available < 0 ? 'text-danger-text' : ''">{{ formatCredits(data.summary.available) }}</span>
        </EuStat>
        <EuStat
          label="Kontostand"
          :value="formatCredits(data.summary.balance)"
          :sub="cur"
          data-testid="credits-balance-total"
        />
        <EuStat
          label="Vorgemerkt"
          :value="formatCredits(data.summary.held - data.deposit)"
          :sub="data.holds.length === 1 ? '1 offene Vormerkung' : `${data.holds.length} offene Vormerkungen`"
          data-testid="credits-held"
        />
        <EuStat
          v-if="data.depositCount"
          label="Im Festgeld"
          :value="formatCredits(data.deposit)"
          data-testid="credits-deposit"
        >
          <template #sub>
            {{ data.depositOpen }} {{ data.depositOpen === 1 ? 'Anlage' : 'Anlagen' }}<template v-if="own">
              · <NuxtLink
                to="/portal/bibliothek?reiter=festgeld"
                class="text-accent-text"
              >ansehen</NuxtLink>
            </template>
          </template>
        </EuStat>
      </div>

      <EuCard v-if="data.holds.length">
        <EuCardHead><EuLabel>VORGEMERKT</EuLabel></EuCardHead>
        <ul class="m-0 list-none p-0">
          <li
            v-for="(h, i) in data.holds"
            :key="h.id"
            class="flex flex-wrap items-center justify-between gap-2 px-5 py-2.5 text-[14px]"
            :class="i ? 'border-t border-line' : ''"
            data-testid="credits-hold"
          >
            <span>
              <EuChip
                size="s"
                class="mr-2"
              >{{ HOLD_KIND[h.kind] ?? h.kind }}</EuChip>{{ h.note }}
            </span>
            <span class="font-mono tabular-nums text-warn-text">−{{ formatCredits(h.amount) }}</span>
          </li>
        </ul>
      </EuCard>

      <div class="flex flex-wrap items-end gap-3">
        <EuField
          label="Quelle"
          class="min-w-52"
        >
          <EuInput
            v-model="source"
            as="select"
            data-testid="credits-source-filter"
          >
            <option value="">
              Alle Buchungen
            </option>
            <option
              v-for="s in data.sources"
              :key="s"
              :value="s"
            >
              {{ creditSourceLabel(s) }}
            </option>
          </EuInput>
        </EuField>
        <span class="pb-2.5 text-[13px] text-ink-muted">{{ shown === 1 ? '1 Buchung' : `${shown} Buchungen` }}</span>
      </div>

      <EuCard>
        <p
          v-if="!rows.length"
          class="m-0 p-5 text-[14px] text-ink-muted"
          data-testid="credits-empty"
        >
          Noch keine Buchungen.
        </p>
        <div
          v-else
          class="overflow-x-auto"
        >
          <table class="w-full border-collapse text-[13px]">
            <thead>
              <tr class="text-left font-mono text-[10px] tracking-[0.12em] text-ink-muted uppercase">
                <th class="px-4 py-2.5 font-medium">
                  Wann
                </th>
                <th class="px-3 py-2.5 font-medium">
                  Quelle
                </th>
                <th class="px-3 py-2.5 font-medium">
                  Buchung
                </th>
                <th class="px-4 py-2.5 text-right font-medium">
                  {{ cur }}
                </th>
              </tr>
            </thead>
            <tbody>
              <template
                v-for="r in rows"
                :key="r.key"
              >
                <tr
                  v-if="r.start"
                  class="border-t border-line align-top"
                  data-testid="credits-deposit-start"
                >
                  <td class="whitespace-nowrap px-4 py-2 text-ink-muted">
                    {{ fmtWhen(r.start.at) }}
                  </td>
                  <td class="whitespace-nowrap px-3 py-2">
                    {{ creditSourceLabel('deposit') }}
                  </td>
                  <td class="px-3 py-2">
                    <span>Festgeld angelegt · {{ r.start.days }} Tage zu {{ pct(r.start.pct) }} %</span>
                    <span class="block text-ink-muted">gesperrt bis {{ formatGermanDate(r.start.dueOn) }}</span>
                  </td>
                  <td class="whitespace-nowrap px-4 py-2 text-right font-mono tabular-nums text-ink-dim">
                    {{ formatCredits(r.start.amount) }} gesperrt
                  </td>
                </tr>
                <tr
                  v-else-if="r.entry"
                  class="border-t border-line align-top"
                  data-testid="credits-entry"
                >
                  <td class="whitespace-nowrap px-4 py-2 text-ink-muted">
                    {{ fmtWhen(r.entry.at) }}
                  </td>
                  <td class="whitespace-nowrap px-3 py-2">
                    {{ creditSourceLabel(r.entry.source) }}
                  </td>
                  <td class="px-3 py-2">
                    <NuxtLink
                      v-if="r.entry.operationId"
                      :to="`/portal/einsaetze/${r.entry.operationId}`"
                      class="text-ink"
                    >{{ r.entry.note }}</NuxtLink>
                    <span v-else>{{ r.entry.note }}</span>
                    <span
                      v-if="r.entry.reason"
                      class="block text-ink-muted"
                    >{{ r.entry.reason }}<template v-if="r.entry.by"> · {{ r.entry.by }}</template></span>
                  </td>
                  <td
                    class="whitespace-nowrap px-4 py-2 text-right font-mono tabular-nums"
                    :class="r.entry.amount < 0 ? 'text-danger-text' : 'text-ok-text'"
                  >
                    {{ formatCredits(r.entry.amount, { sign: true }) }}
                  </td>
                </tr>
              </template>
            </tbody>
          </table>
        </div>
      </EuCard>
      <div
        v-if="pages > 1"
        class="flex items-center gap-3"
      >
        <EuButton
          size="s"
          :disabled="page <= 1"
          @click="page--"
        >
          Neuere
        </EuButton>
        <span class="text-[13px] text-ink-muted">Seite {{ page }} von {{ pages }}</span>
        <EuButton
          size="s"
          :disabled="page >= pages"
          @click="page++"
        >
          Ältere
        </EuButton>
      </div>
    </template>
  </div>
</template>
