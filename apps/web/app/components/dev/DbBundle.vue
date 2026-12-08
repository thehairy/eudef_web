<script setup lang="ts">
/*
 * Entwicklerportal › 06 Datenbank › Datensatz: „alles zu Mitglied X“ oder „alles zu Mission Y“ (oder zu einer Zeile
 * jeder anderen Tabelle mit einfachem Primärschlüssel). Der Server holt die Zeile und jede Tabelle, die per
 * Fremdschlüssel darauf zeigt; für Tabellen, die ihr gehören (ON DELETE CASCADE, bei Missionen auch das AAR), eine
 * Ebene tiefer. Je Tabelle höchstens 100 Zeilen. Export als eine JSON-Datei. Zustand in der Adresse (root, id).
 */
import { DB_BUNDLE_PRESETS, DB_CONSOLE, type DbCell, dbLabelColumn } from '@eudef/domain'
import type { DbBundle, DbBundleGroup, DbGridColumn, DbRowsResult, DbTableInfo } from '../../../server/lib/db-console'
import { apiError } from '~/utils/format'

const props = defineProps<{ tables: readonly DbTableInfo[] }>()
const emit = defineEmits<{ browse: [table: string, filter?: string] }>()

const route = useRoute()
const { conn, withConn } = useDbConnection()
const router = useRouter()
const root = computed(() => (typeof route.query.root === 'string' && props.tables.some(t => t.name === route.query.root) ? route.query.root : props.tables.some(t => t.name === 'member') ? 'member' : props.tables[0]?.name ?? ''))
const id = computed(() => (typeof route.query.id === 'string' && route.query.id ? route.query.id : null))
function go(next: { root?: string, id?: string | null }) {
  const query: Record<string, string> = { tab: 'datensatz', root: next.root ?? root.value }
  const i = next.id === undefined ? id.value : next.id
  if (i) query.id = i
  void router.replace({ query: withConn(query) })
}
// Vorlagen (Mitglied, Mission) nur, wo es die Tabellen gibt, also in der Portal-Datenbank
const presets = computed(() => (conn.value === 'portal' ? DB_BUNDLE_PRESETS.filter(p => props.tables.some(t => t.name === p.table)) : []))
const preset = computed(() => presets.value.find(p => p.table === root.value) ?? null)
const otherTables = computed(() => props.tables.filter(t => !presets.value.some(p => p.table === t.name)))

/* Suche nach der Wurzelzeile (über das Datagrid, steht damit auch im Protokoll) */
const search = ref('')
const hits = ref<{ id: string, label: string }[]>([])
const searching = ref(false)
let timer: ReturnType<typeof setTimeout> | undefined
watch([search, root], () => {
  clearTimeout(timer)
  hits.value = []
  const needle = search.value.trim()
  if (!needle) return
  timer = setTimeout(async () => {
    searching.value = true
    try {
      const res = await $fetch<DbRowsResult>(`/api/dev/db/tables/${encodeURIComponent(root.value)}/rows`, { query: withConn({ q: needle, size: 25 }) })
      const pkIdx = res.columns.findIndex(c => c.key === 'PRI')
      const label = dbLabelColumn(res.columns.filter(c => !c.protected).map(c => c.name))
      const lIdx = label ? res.columns.findIndex(c => c.name === label) : -1
      hits.value = pkIdx < 0 ? [] : res.rows.slice(0, 8).map(r => ({ id: String(r[pkIdx]), label: lIdx >= 0 ? String(r[lIdx] ?? '') : '' }))
    }
    catch {
      hits.value = []
    }
    finally {
      searching.value = false
    }
  }, 350)
})
function pickTable(v: string | number | null | undefined) {
  if (v) go({ root: String(v), id: null })
}
function pick(i: string) {
  search.value = ''
  go({ id: i })
}

/* Datensatz laden */
const data = ref<DbBundle | null>(null)
const error = ref('')
const loading = ref(false)
const open = ref(new Set<string>())
watch([root, id], async ([r, i]) => {
  data.value = null
  error.value = ''
  open.value = new Set()
  if (!i) return
  loading.value = true
  try {
    data.value = await $fetch<DbBundle>('/api/dev/db/bundle', { query: withConn({ table: r, id: i }) })
    // Kleine Datensätze gleich offen
    if (data.value.groups.length <= 4) open.value = new Set(data.value.groups.map(g => g.via))
  }
  catch (e) {
    error.value = apiError(e).message
  }
  finally {
    loading.value = false
  }
}, { immediate: true })

const level1 = computed(() => data.value?.groups.filter(g => g.level === 1) ?? [])
const level2 = computed(() => data.value?.groups.filter(g => g.level === 2) ?? [])
const rowCount = computed(() => (data.value ? data.value.groups.reduce((n, g) => n + g.rows.length, 1) : 0))
function toggle(via: string) {
  const next = new Set(open.value)
  if (next.has(via)) next.delete(via)
  else next.add(via)
  open.value = next
}
function toggleAll() {
  if (!data.value) return
  open.value = open.value.size === data.value.groups.length ? new Set() : new Set(data.value.groups.map(g => g.via))
}

const label = (labels: Record<string, Record<string, string>>, col: string, v: DbCell) => (v === null ? '' : labels[col]?.[String(v)] ?? '')
/** Spalte, über die die Gruppe an der Wurzel hängt (für den Sprung ins Datagrid) */
function viaColumn(g: DbBundleGroup) {
  return g.level === 1 ? g.via.split('.')[1] ?? null : null
}

function exportJson() {
  if (!data.value) return
  const asObjects = (cols: readonly DbGridColumn[], rows: readonly (readonly DbCell[])[]) => rows.map(r => Object.fromEntries(cols.map((c, i) => [c.name, r[i] ?? null])))
  const out = {
    root: { table: data.value.root.table, [data.value.root.key]: data.value.root.id, row: asObjects(data.value.root.columns, [data.value.root.row])[0] },
    tables: data.value.groups.map(g => ({ table: g.table, via: g.via, total: g.total, rows: asObjects(g.columns, g.rows) })),
    note: `Je Tabelle höchstens ${DB_CONSOLE.bundleRows} Zeilen; geschützte Spalten sind leer.`,
  }
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' }))
  a.download = `datensatz-${data.value.root.table}-${data.value.root.id}.json`
  a.click()
  URL.revokeObjectURL(a.href)
}
</script>

<template>
  <div class="flex flex-col gap-5">
    <EuCard>
      <EuCardHead>
        <EuLabel>DATENSATZ</EuLabel>
        <span class="text-[12px] text-ink-muted">eine Zeile und alles, was per Fremdschlüssel daran hängt</span>
      </EuCardHead>
      <div class="flex flex-col gap-3 px-5 py-4">
        <div class="flex flex-wrap items-center gap-2">
          <EuButton
            v-for="p in presets"
            :key="p.table"
            size="s"
            :variant="root === p.table ? 'primary' : undefined"
            :data-testid="`db-bundle-preset-${p.table}`"
            @click="go({ root: p.table, id: null })"
          >
            {{ p.label }}
          </EuButton>
          <EuInput
            :model-value="preset ? '' : root"
            as="select"
            size="s"
            aria-label="Andere Tabelle"
            data-testid="db-bundle-table"
            @update:model-value="pickTable"
          >
            <option value="">
              Andere Tabelle …
            </option>
            <option
              v-for="t in otherTables"
              :key="t.name"
              :value="t.name"
            >
              {{ t.name }}
            </option>
          </EuInput>
        </div>
        <div class="relative flex flex-wrap items-center gap-2">
          <EuInput
            v-model="search"
            size="s"
            class="w-80"
            :placeholder="`${preset?.label ?? root} suchen: ${preset?.hint ?? 'Text oder ID'}`"
            :aria-label="`${preset?.label ?? root} suchen`"
            data-testid="db-bundle-search"
            @keydown.enter="hits[0] ? pick(hits[0].id) : /^\d+$/.test(search.trim()) && pick(search.trim())"
          />
          <span
            v-if="searching"
            class="text-[12px] text-ink-dim"
          >sucht …</span>
          <span
            v-else-if="search.trim() && !hits.length"
            class="text-[12px] text-ink-dim"
          >nichts gefunden{{ /^\d+$/.test(search.trim()) ? ', Enter öffnet die ID' : '' }}</span>
        </div>
        <div
          v-if="hits.length"
          class="flex flex-wrap gap-2"
        >
          <button
            v-for="h in hits"
            :key="h.id"
            type="button"
            class="cursor-pointer rounded-xs border border-line-strong bg-transparent px-2 py-1 font-mono text-[12.5px] text-ink-soft hover:border-accent"
            data-testid="db-bundle-hit"
            @click="pick(h.id)"
          >
            <span class="text-accent-text">#{{ h.id }}</span> {{ h.label }}
          </button>
        </div>
      </div>
    </EuCard>

    <EuCard
      v-if="loading"
      class="px-5 py-4 text-[13px] text-ink-muted"
    >
      Sammle alle verknüpften Tabellen …
    </EuCard>
    <EuNotice
      v-else-if="error"
      variant="danger"
      data-testid="db-bundle-error"
    >
      {{ error }}
    </EuNotice>
    <EuCard
      v-else-if="!id"
      class="px-5 py-4 text-[13px] text-ink-muted"
    >
      Oben suchen und eine Zeile wählen. Aus dem Datagrid geht es auch: Zeile öffnen › „Alles dazu (Datensatz)“.
    </EuCard>

    <template v-else-if="data">
      <EuCard data-testid="db-bundle-root">
        <EuCardHead class="flex-wrap gap-3">
          <div class="flex min-w-0 flex-col">
            <EuLabel>{{ (preset?.label ?? data.root.table).toUpperCase() }} · {{ data.root.key }} {{ data.root.id }}</EuLabel>
            <b
              class="font-display text-[20px] text-ink"
              data-testid="db-bundle-title"
            >{{ data.root.label ?? `${data.root.table} #${data.root.id}` }}</b>
          </div>
          <span
            class="text-[12px] text-ink-muted"
            data-testid="db-bundle-meta"
          >{{ data.groups.length }} {{ data.groups.length === 1 ? 'Tabelle' : 'Tabellen' }} · {{ rowCount.toLocaleString('de-DE') }} Zeilen · {{ data.ms }} ms</span>
          <span class="flex-1" />
          <EuButton
            size="s"
            data-testid="db-bundle-toggle-all"
            @click="toggleAll"
          >
            {{ open.size === data.groups.length ? 'Alle zuklappen' : 'Alle aufklappen' }}
          </EuButton>
          <EuButton
            size="s"
            data-testid="db-bundle-export"
            @click="exportJson"
          >
            JSON
          </EuButton>
        </EuCardHead>
        <dl class="m-0 grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-x-5 gap-y-2 px-5 py-4">
          <div
            v-for="(c, i) in data.root.columns"
            :key="c.name"
            class="flex min-w-0 flex-col"
          >
            <dt class="font-mono text-[11px] text-ink-dim">
              {{ c.name }}
            </dt>
            <dd
              class="m-0 truncate font-mono text-[12.5px]"
              :class="data.root.row[i] === null ? 'text-ink-dim italic' : 'text-ink-soft'"
              :title="c.protected ? 'geschützt' : String(data.root.row[i] ?? 'NULL')"
            >
              {{ c.protected ? 'geschützt' : dbCellText(data.root.row[i] ?? null, c.shape) }}<span
                v-if="label(data.root.labels, c.name, data.root.row[i] ?? null)"
                class="text-ink-muted"
              > · {{ label(data.root.labels, c.name, data.root.row[i] ?? null) }}</span>
            </dd>
          </div>
        </dl>
      </EuCard>

      <EuNotice
        v-if="data.skipped.length"
        variant="warn"
      >
        Mehr als {{ DB_CONSOLE.bundleGroups }} Tabellen mit Treffern; nicht geladen: {{ data.skipped.join(', ') }}.
      </EuNotice>

      <template
        v-for="part in [{ key: 1, title: 'ZEIGT DIREKT HIERHER', list: level1 }, { key: 2, title: 'HÄNGT AN ZEILEN, DIE DAZUGEHÖREN', list: level2 }]"
        :key="part.key"
      >
        <section
          v-if="part.list.length"
          class="flex flex-col gap-2"
        >
          <EuLabel>{{ part.title }} ({{ part.list.length }})</EuLabel>
          <EuCard
            v-for="g in part.list"
            :key="g.via"
            :data-table="g.table"
            data-testid="db-bundle-group"
          >
            <button
              type="button"
              class="flex w-full cursor-pointer flex-wrap items-center gap-x-3 gap-y-1 border-0 bg-transparent px-5 py-3 text-left"
              :aria-expanded="open.has(g.via)"
              data-testid="db-bundle-group-head"
              @click="toggle(g.via)"
            >
              <span class="text-ink-dim"><EuGlyph :name="open.has(g.via) ? 'chevron-down' : 'chevron-right'" /></span>
              <b class="font-mono text-[14px] text-ink">{{ g.table }}</b>
              <EuChip size="s">
                {{ g.area }}
              </EuChip>
              <EuChip
                v-if="g.owned"
                size="s"
                variant="ok"
              >
                gehört dazu
              </EuChip>
              <span class="font-mono text-[11.5px] text-ink-dim">über {{ g.via }}</span>
              <span class="flex-1" />
              <span
                class="text-[12px] text-ink-muted"
                data-testid="db-bundle-count"
              >{{ g.total > g.rows.length ? `${g.rows.length} von ${g.total.toLocaleString('de-DE')}` : g.total.toLocaleString('de-DE') }} {{ g.total === 1 ? 'Zeile' : 'Zeilen' }}</span>
            </button>
            <template v-if="open.has(g.via)">
              <div class="max-h-[50vh] overflow-auto border-t border-line">
                <table class="w-full border-collapse text-left text-[12.5px]">
                  <thead class="sticky top-0 bg-surface-100">
                    <tr class="border-b border-line">
                      <th
                        v-for="c in g.columns"
                        :key="c.name"
                        class="px-3 py-2 font-mono font-medium whitespace-nowrap text-ink"
                      >
                        {{ c.name }}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr
                      v-for="(r, ri) in g.rows"
                      :key="ri"
                      class="border-b border-line"
                      data-testid="db-bundle-row"
                    >
                      <td
                        v-for="(c, ci) in g.columns"
                        :key="c.name"
                        class="max-w-[320px] truncate px-3 py-1.5 font-mono"
                        :class="r[ci] === null ? 'text-ink-dim italic' : 'text-ink-soft'"
                        :title="c.protected ? 'geschützt' : String(r[ci] ?? 'NULL')"
                      >
                        {{ c.protected ? 'geschützt' : dbCellText(r[ci] ?? null, c.shape) }}<span
                          v-if="label(g.labels, c.name, r[ci] ?? null)"
                          class="text-ink-muted"
                        > · {{ label(g.labels, c.name, r[ci] ?? null) }}</span>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <div
                v-if="viaColumn(g) || g.total > g.rows.length"
                class="flex flex-wrap items-center gap-3 border-t border-line px-5 py-2.5 text-[12px] text-ink-muted"
              >
                <span v-if="g.total > g.rows.length">Gezeigt sind die ersten {{ g.rows.length }}.</span>
                <EuButton
                  v-if="viaColumn(g)"
                  size="s"
                  variant="ghost"
                  data-testid="db-bundle-browse"
                  @click="emit('browse', g.table, `${viaColumn(g)}:eq:${data.root.id}`)"
                >
                  Im Datagrid öffnen <EuGlyph name="arrow-right" />
                </EuButton>
              </div>
            </template>
          </EuCard>
        </section>
      </template>

      <p
        v-if="data.empty.length"
        class="m-0 text-[12px] text-ink-dim"
        data-testid="db-bundle-empty"
      >
        Ohne Treffer ({{ data.empty.length }}): {{ data.empty.join(', ') }}
      </p>
    </template>
  </div>
</template>
