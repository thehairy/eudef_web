<script setup lang="ts">
/*
 * Entwicklerportal › 06 Datenbank › Tabellen: alle Tabellen mit Bereich, Zeilen (aus information_schema, bei InnoDB
 * geschätzt), Daten, Index und Wachstum pro Woche; Suche nach Name oder Bereich, Sortierung per Klick auf die Spalte.
 */
import { fmtSize } from '@eudef/domain'
import type { DbUsage } from '../../../server/lib/db-usage'

const props = defineProps<{ data: DbUsage }>()

type SortKey = 'name' | 'area' | 'rows' | 'data' | 'index' | 'total' | 'growth'
const COLS: { key: SortKey, label: string, num?: boolean }[] = [
  { key: 'name', label: 'Tabelle' },
  { key: 'area', label: 'Bereich' },
  { key: 'rows', label: 'Zeilen (ca.)', num: true },
  { key: 'data', label: 'Daten', num: true },
  { key: 'index', label: 'Index', num: true },
  { key: 'total', label: 'Gesamt' },
  { key: 'growth', label: 'pro Woche', num: true },
]
const SORT_LABEL: Record<SortKey, string> = { name: 'Name', area: 'Bereich', rows: 'Zeilen', data: 'Daten', index: 'Index', total: 'Größe', growth: 'Wachstum' }
const sortKey = ref<SortKey>('total')
const desc = ref(true)
function sortBy(k: SortKey) {
  if (sortKey.value === k) desc.value = !desc.value
  else {
    sortKey.value = k
    desc.value = k !== 'name' && k !== 'area'
  }
}
const q = ref('')
type Row = DbUsage['tables'][number]
const value = (t: Row, k: SortKey): string | number => {
  switch (k) {
    case 'name': return t.name
    case 'area': return t.areaLabel
    case 'rows': return t.rows
    case 'data': return t.dataBytes
    case 'index': return t.indexBytes
    case 'total': return t.dataBytes + t.indexBytes
    case 'growth': return t.perWeek ?? Number.NEGATIVE_INFINITY
  }
}
const rows = computed(() => {
  const needle = q.value.trim().toLowerCase()
  const list = needle ? props.data.tables.filter(t => t.name.toLowerCase().includes(needle) || t.areaLabel.toLowerCase().includes(needle)) : [...props.data.tables]
  const dir = desc.value ? -1 : 1
  return list.sort((a, b) => {
    const x = value(a, sortKey.value)
    const y = value(b, sortKey.value)
    const c = typeof x === 'string' ? x.localeCompare(String(y), 'de') : x - (y as number)
    return c * dir || a.name.localeCompare(b.name)
  })
})
const max = computed(() => Math.max(1, ...props.data.tables.map(t => t.dataBytes + t.indexBytes)))
const growthKnown = computed(() => props.data.summary.growth.enough)
const fmtGrowth = (n: number | null) => (n === null ? '–' : Math.abs(n) < 1024 ? '±0' : `${n > 0 ? '+' : '−'}${fmtSize(Math.abs(n))}`)
const hasBlobs = computed(() => props.data.tables.some(t => t.name === 'gallery_file'))
</script>

<template>
  <div class="flex flex-col gap-4">
    <div class="flex flex-wrap items-center gap-3">
      <EuInput
        v-model="q"
        type="search"
        placeholder="Tabelle oder Bereich suchen"
        class="min-w-[260px]"
        aria-label="Tabelle suchen"
        data-testid="db-table-search"
      />
      <span class="text-[12px] text-ink-muted">{{ rows.length === data.tables.length ? `${data.tables.length} Tabellen` : `${rows.length} von ${data.tables.length} Tabellen` }} · sortiert nach {{ SORT_LABEL[sortKey] }}</span>
    </div>
    <EuCard>
      <EuCardHead>
        <EuLabel>TABELLEN</EuLabel>
        <span class="text-[12px] text-ink-dim">Zahlen aus information_schema (Zeilen geschätzt)</span>
      </EuCardHead>
      <p
        v-if="!rows.length"
        class="m-0 px-5 py-4 text-[14px] text-ink-muted"
      >
        Keine Tabelle passt zur Suche.
      </p>
      <div
        v-else
        class="overflow-x-auto"
      >
        <table class="w-full border-collapse text-left text-[13px]">
          <thead>
            <tr class="font-mono text-[11px] tracking-[0.06em] text-ink-muted uppercase">
              <th
                v-for="(col, i) in COLS"
                :key="col.key"
                class="py-1.5 font-normal"
                :class="[i === 0 ? 'pl-5' : 'pl-3', i === COLS.length - 1 ? 'pr-5' : 'pr-0', col.num ? 'text-right' : '']"
                :aria-sort="sortKey === col.key ? (desc ? 'descending' : 'ascending') : undefined"
              >
                <button
                  type="button"
                  class="cursor-pointer border-0 bg-transparent p-1 font-mono text-[11px] tracking-[0.06em] uppercase"
                  :class="sortKey === col.key ? 'text-ink' : 'text-ink-muted'"
                  :data-testid="`db-sort-${col.key}`"
                  @click="sortBy(col.key)"
                >
                  {{ col.label }}<span
                    v-if="sortKey === col.key"
                    aria-hidden="true"
                  > {{ desc ? '↓' : '↑' }}</span>
                </button>
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="t in rows"
              :key="t.name"
              class="border-t border-line text-ink-soft"
              data-testid="db-table-row"
            >
              <td class="py-2 pl-5 font-mono font-semibold text-ink">
                {{ t.name }}
              </td>
              <td class="py-2 pl-3 text-ink-muted">
                {{ t.areaLabel }}
              </td>
              <td class="py-2 pl-3 text-right font-mono text-[12px]">
                {{ t.rows.toLocaleString('de-DE') }}
              </td>
              <td class="py-2 pl-3 text-right font-mono text-[12px] whitespace-nowrap">
                {{ fmtSize(t.dataBytes) }}
              </td>
              <td class="py-2 pl-3 text-right font-mono text-[12px] whitespace-nowrap">
                {{ fmtSize(t.indexBytes) }}
              </td>
              <td class="min-w-[140px] py-2 pl-3">
                <span
                  class="block h-1.5 overflow-hidden rounded-full bg-surface-300"
                  :title="fmtSize(t.dataBytes + t.indexBytes)"
                >
                  <i
                    class="block h-full bg-accent"
                    :style="{ width: `${Math.max(1, ((t.dataBytes + t.indexBytes) / max) * 100)}%` }"
                  />
                </span>
              </td>
              <td
                class="py-2 pr-5 pl-3 text-right font-mono text-[12px] whitespace-nowrap"
                :class="t.perWeek !== null && t.perWeek >= 10 * 1024 * 1024 ? 'text-warn-text' : 'text-ink-muted'"
              >
                {{ growthKnown ? fmtGrowth(t.perWeek) : '–' }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </EuCard>
    <EuNotice
      v-if="hasBlobs"
      variant="plain"
    >
      <b>gallery_file</b> hält die Galerie-Bilder als MEDIUMBLOB (große Fassung und Vorschau), Changelog-, Startseiten- und Kartenbilder sowie Briefing-Anhänge liegen als Base64 in ihren Tabellen. Wird es eng: Galerie-Papierkorb kürzer stellen oder Bilder später auf den Webspace auslagern.
    </EuNotice>
    <span
      v-if="!growthKnown"
      class="text-[12px] text-ink-dim"
    >„pro Woche“ erscheint, sobald eine Woche Tagesmessungen da ist.</span>
  </div>
</template>
