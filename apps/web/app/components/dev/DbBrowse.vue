<script setup lang="ts">
/*
 * Entwicklerportal › 06 Datenbank › Daten (nur lesen): links die Tabellen nach Bereich, rechts das Datagrid mit Suche,
 * Spaltenfiltern, Sortierung per Spaltenkopf und Seiten zu 100 Zeilen (LIMIT/OFFSET, nie die ganze Tabelle).
 * Fremdschlüssel zeigen den Namen der verknüpften Zeile und springen per Klick dorthin; die erste Spalte öffnet die
 * Zeile in der Schublade (alle Felder, Verweise anderer Tabellen). Geschützte Spalten liest der Server gar nicht,
 * BLOBs nur als Größe, lange Texte gekürzt. Export der angezeigten Seite als CSV oder JSON.
 */
import { DB_CONSOLE, type DbCell, type DbFilter, type DbFilterOp, dbToCsv, dbToJson, formatDbFilters, parseDbFilters } from '@eudef/domain'
import type { DbRowsResult, DbTableInfo } from '../../../server/lib/db-console'
import { apiError } from '~/utils/format'

const props = defineProps<{ tables: readonly DbTableInfo[], ops: readonly { op: DbFilterOp, label: string, needsValue: boolean }[], writeActive?: boolean }>()
const emit = defineEmits<{ schema: [table: string], bundle: [table: string, id: string] }>()

const route = useRoute()
const { withConn } = useDbConnection()
const toast = useToast()
const router = useRouter()
const table = computed(() => (typeof route.query.t === 'string' && props.tables.some(t => t.name === route.query.t) ? route.query.t : null))
const page = computed(() => Math.max(1, Number(route.query.p) || 1))
const sort = computed(() => (typeof route.query.s === 'string' ? route.query.s : ''))
const dir = computed(() => (route.query.d === 'desc' ? 'desc' : 'asc'))
const filters = computed(() => parseDbFilters(route.query.f))
const search = computed(() => (typeof route.query.q === 'string' ? route.query.q : ''))
const size = ref(100)

function go(next: Record<string, string | number | undefined>, reset = true) {
  const query: Record<string, string> = { tab: 'daten' }
  const merged = { t: table.value ?? undefined, p: reset ? undefined : page.value, s: sort.value || undefined, d: dir.value === 'desc' ? 'desc' : undefined, f: formatDbFilters(filters.value) || undefined, q: search.value || undefined, ...next }
  for (const [k, v] of Object.entries(merged)) if (v !== undefined && v !== '' && !(k === 'p' && Number(v) === 1)) query[k] = String(v)
  void router.replace({ query: withConn(query) })
}

const data = ref<DbRowsResult | null>(null)
const error = ref('')
const loading = ref(false)
let seq = 0
async function load() {
  if (!table.value) {
    data.value = null
    return
  }
  const mine = ++seq
  loading.value = true
  error.value = ''
  try {
    const res = await $fetch<DbRowsResult>(`/api/dev/db/tables/${encodeURIComponent(table.value)}/rows`, {
      query: withConn({ page: page.value, size: size.value, sort: sort.value || undefined, dir: dir.value, q: search.value || undefined, f: formatDbFilters(filters.value) || undefined }),
    })
    if (mine === seq) data.value = res
  }
  catch (e) {
    if (mine === seq) {
      error.value = apiError(e).message
      data.value = null
    }
  }
  finally {
    if (mine === seq) loading.value = false
  }
}
watch(() => [table.value, page.value, sort.value, dir.value, route.query.f, search.value, size.value], () => void load(), { immediate: true })

// Suche mit kurzer Pause
const searchInput = ref(search.value)
watch(search, v => (searchInput.value = v))
let searchTimer: ReturnType<typeof setTimeout> | undefined
watch(searchInput, (v) => {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    if (v !== search.value) go({ q: v || undefined })
  }, 350)
})

function sortBy(col: string) {
  if (sort.value === col) go({ s: col, d: dir.value === 'asc' ? 'desc' : 'asc' })
  else go({ s: col, d: undefined })
}

/* Filter */
const adding = ref(false)
const draft = reactive<{ column: string, op: DbFilterOp, value: string }>({ column: '', op: 'contains', value: '' })
const filterable = computed(() => data.value?.columns.filter(c => !c.protected) ?? [])
function openFilter() {
  draft.column = filterable.value[0]?.name ?? ''
  draft.op = 'contains'
  draft.value = ''
  adding.value = true
}
function addFilter() {
  const def = props.ops.find(o => o.op === draft.op)
  if (!draft.column || !def) return
  const f: DbFilter = def.needsValue ? { column: draft.column, op: draft.op, value: draft.value } : { column: draft.column, op: draft.op }
  go({ f: formatDbFilters([...filters.value, f]) })
  adding.value = false
}
function removeFilter(i: number) {
  go({ f: formatDbFilters(filters.value.filter((_, k) => k !== i)) || undefined })
}
const opLabel = (op: DbFilterOp) => props.ops.find(o => o.op === op)?.label ?? op

/* Spalten ein-/ausblenden (je Tabelle, nur in dieser Sitzung) */
const hidden = ref<Record<string, string[]>>({})
const colsOpen = ref(false)
const visible = computed(() => (data.value ? data.value.columns.map((c, i) => ({ c, i })).filter(({ c }) => !(hidden.value[data.value!.table] ?? []).includes(c.name)) : []))
function toggleCol(name: string) {
  const t = data.value?.table
  if (!t) return
  const cur = hidden.value[t] ?? []
  hidden.value = { ...hidden.value, [t]: cur.includes(name) ? cur.filter(x => x !== name) : [...cur, name] }
}

/* Fremdschlüssel: Sprung zur verknüpften Zeile */
function follow(ref: { table: string, column: string }, value: DbCell) {
  void router.replace({ query: withConn({ tab: 'daten', t: ref.table, f: formatDbFilters([{ column: ref.column, op: 'eq', value: String(value) }]) }) })
}
const label = (col: string, v: DbCell) => (v === null ? null : data.value?.labels[col]?.[String(v)] ?? null)

/* Schublade */
const drawer = ref<number | null>(null)
const drawerRow = computed(() => (drawer.value === null ? null : data.value?.rows[drawer.value] ?? null))

/* Schreibmodus: Felder im Seitenfeld ändern (nicht Schlüssel, geschützte, Binärdaten oder gekürzte lange Texte) */
const edits = ref<Record<string, { value: string, isNull: boolean }>>({})
watch(drawer, () => (edits.value = {}))
function editable(c: DbRowsResult['columns'][number], v: DbCell) {
  return !!props.writeActive && c.key !== 'PRI' && !c.protected && c.shape !== 'binary' && !(c.shape === 'long' && typeof v === 'string' && v.length > DB_CONSOLE.cellMaxChars)
}
function fieldValue(name: string, v: DbCell) {
  return edits.value[name] ?? { value: v === null ? '' : String(v), isNull: v === null }
}
function setField(name: string, v: DbCell, patch: Partial<{ value: string, isNull: boolean }>) {
  edits.value = { ...edits.value, [name]: { ...fieldValue(name, v), ...patch } }
}
const dirty = computed(() => {
  if (!data.value || drawerRow.value === null) return []
  return Object.entries(edits.value).filter(([name, e]) => {
    const v = drawerRow.value![data.value!.columns.findIndex(c => c.name === name)] ?? null
    return e.isNull ? v !== null : v === null || e.value !== String(v)
  }).map(([name]) => name)
})
const saving = ref(false)
async function saveEdits() {
  if (!data.value || drawerRow.value === null || !dirty.value.length) return
  const row = drawerRow.value
  const cols = data.value.columns
  const at = (name: string) => row[cols.findIndex(c => c.name === name)] ?? null
  saving.value = true
  try {
    const res = await $fetch<{ writeId: number }>('/api/dev/db/write/edit', {
      query: withConn({}),
      method: 'POST',
      body: {
        table: data.value.table,
        changes: [{
          key: Object.fromEntries(pk.value.map(c => [c.name, at(c.name)])),
          set: Object.fromEntries(dirty.value.map(n => [n, edits.value[n]!.isNull ? null : edits.value[n]!.value])),
          old: Object.fromEntries(dirty.value.map(n => [n, at(n)])),
        }],
      },
    })
    toast.add({ title: `Gespeichert (Änderung #${res.writeId}).`, color: 'success' })
    edits.value = {}
    await load()
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    saving.value = false
  }
}
const pk = computed(() => data.value?.columns.filter(c => c.key === 'PRI') ?? [])
const refs = ref<{ refs: { table: string, column: string, count: number | null }[], more: number } | null>(null)
watch(drawer, async (i) => {
  refs.value = null
  if (i === null || !data.value || pk.value.length !== 1) return
  const col = pk.value[0]!
  const v = data.value.rows[i]?.[data.value.columns.indexOf(col)]
  if (v === null || v === undefined) return
  refs.value = await $fetch<typeof refs.value>(`/api/dev/db/tables/${encodeURIComponent(data.value.table)}/refs`, { query: withConn({ column: col.name, value: String(v) }) }).catch(() => null)
})
watch(() => data.value?.table, () => (drawer.value = null))
/** Schlüssel der offenen Zeile für „Datensatz“ (nur bei einfachem Primärschlüssel) */
const drawerKey = computed(() => {
  if (!data.value || drawerRow.value === null || pk.value.length !== 1) return null
  const v = drawerRow.value[data.value.columns.indexOf(pk.value[0]!)]
  return v === null || v === undefined ? null : String(v)
})
const memberLink = computed(() => {
  if (data.value?.table !== 'member' || drawerRow.value === null) return null
  const id = drawerRow.value[data.value.columns.findIndex(c => c.name === 'id')]
  return id ? `/portal/mitglieder/${id}` : null
})

/* Export der angezeigten Seite */
function download(kind: 'csv' | 'json') {
  if (!data.value) return
  const cols = data.value.columns.map(c => c.name)
  const body = kind === 'csv' ? dbToCsv(cols, data.value.rows) : dbToJson(cols, data.value.rows)
  const blob = new Blob([kind === 'csv' ? `\uFEFF${body}` : body], { type: kind === 'csv' ? 'text/csv;charset=utf-8' : 'application/json' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `${data.value.table}-seite-${data.value.page}.${kind}`
  a.click()
  URL.revokeObjectURL(a.href)
}

const pages = computed(() => (data.value ? Math.max(1, Math.ceil(data.value.total / data.value.size)) : 1))
const fmtNum = (n: number) => n.toLocaleString('de-DE')
const cellText = dbCellText
const isJson = (v: DbCell) => typeof v === 'string' && /^[[{]/.test(v.trim())
function pretty(v: DbCell): string {
  if (typeof v !== 'string') return String(v)
  try {
    return JSON.stringify(JSON.parse(v), null, 2)
  }
  catch {
    return v
  }
}
</script>

<template>
  <div class="grid grid-cols-[minmax(0,1fr)] gap-5 min-[1100px]:grid-cols-[260px_minmax(0,1fr)]">
    <DevDbTableList
      :tables="tables"
      :selected="table"
      @select="t => go({ t, s: undefined, d: undefined, f: undefined, q: undefined })"
    />
    <div class="min-w-0">
      <EuCard
        v-if="!table"
        class="p-6 text-[14px] text-ink-muted"
      >
        Links eine Tabelle wählen.
      </EuCard>
      <EuCard
        v-else
        class="min-w-0"
        data-testid="db-grid"
      >
        <EuCardHead class="flex-wrap gap-3">
          <b
            class="font-mono text-[15px] text-ink"
            data-testid="db-grid-table"
          >{{ table }}</b>
          <EuChip
            v-if="data"
            size="s"
          >
            {{ data.area }}
          </EuChip>
          <span
            v-if="data"
            class="text-[12px] text-ink-muted"
            data-testid="db-grid-total"
          >{{ fmtNum(data.total) }} {{ data.total === 1 ? 'Zeile' : 'Zeilen' }} · {{ data.ms }} ms</span>
          <span class="flex-1" />
          <div class="relative">
            <EuButton
              size="s"
              :aria-expanded="colsOpen"
              data-testid="db-cols"
              @click="colsOpen = !colsOpen"
            >
              Spalten <EuGlyph name="chevron-down" />
            </EuButton>
            <div
              v-if="colsOpen && data"
              class="absolute right-0 z-20 mt-1 flex max-h-80 w-60 flex-col gap-1 overflow-y-auto rounded-md border border-line bg-surface-200 p-2"
            >
              <label
                v-for="c in data.columns"
                :key="c.name"
                class="flex items-center gap-2 font-mono text-[12px] text-ink-soft"
              >
                <input
                  type="checkbox"
                  :checked="!(hidden[data.table] ?? []).includes(c.name)"
                  @change="toggleCol(c.name)"
                >
                {{ c.name }}
              </label>
            </div>
          </div>
          <EuButton
            size="s"
            :disabled="!data"
            data-testid="db-export-csv"
            @click="download('csv')"
          >
            CSV
          </EuButton>
          <EuButton
            size="s"
            :disabled="!data"
            @click="download('json')"
          >
            JSON
          </EuButton>
          <EuButton
            size="s"
            data-testid="db-to-schema"
            @click="emit('schema', table)"
          >
            Schema
          </EuButton>
        </EuCardHead>
        <div class="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
          <EuInput
            v-model="searchInput"
            size="s"
            class="w-64"
            :placeholder="`In ${table} suchen …`"
            aria-label="In der Tabelle suchen"
            data-testid="db-grid-search"
          />
          <EuChip
            v-for="(f, i) in filters"
            :key="i"
            size="s"
            variant="ok"
            data-testid="db-filter-chip"
          >
            {{ f.column }} {{ opLabel(f.op) }} {{ f.value ?? '' }}
            <button
              type="button"
              class="cursor-pointer border-0 bg-transparent p-0 text-inherit"
              :aria-label="`Filter ${f.column} entfernen`"
              @click="removeFilter(i)"
            >
              <EuGlyph name="x" />
            </button>
          </EuChip>
          <template v-if="adding">
            <EuInput
              v-model="draft.column"
              as="select"
              size="s"
              aria-label="Spalte"
              data-testid="db-filter-column"
            >
              <option
                v-for="c in filterable"
                :key="c.name"
                :value="c.name"
              >
                {{ c.name }}
              </option>
            </EuInput>
            <EuInput
              v-model="draft.op"
              as="select"
              size="s"
              aria-label="Bedingung"
              data-testid="db-filter-op"
            >
              <option
                v-for="o in ops"
                :key="o.op"
                :value="o.op"
              >
                {{ o.label }}
              </option>
            </EuInput>
            <EuInput
              v-if="ops.find(o => o.op === draft.op)?.needsValue"
              v-model="draft.value"
              size="s"
              class="w-40"
              aria-label="Wert"
              data-testid="db-filter-value"
              @keydown.enter="addFilter"
            />
            <EuButton
              size="s"
              variant="primary"
              data-testid="db-filter-add"
              @click="addFilter"
            >
              Filtern
            </EuButton>
            <EuButton
              size="s"
              variant="ghost"
              @click="adding = false"
            >
              Abbrechen
            </EuButton>
          </template>
          <EuButton
            v-else
            size="s"
            data-testid="db-filter-open"
            @click="openFilter"
          >
            + Filter
          </EuButton>
          <span class="flex-1" />
          <span class="text-[12px] text-ink-dim">nur lesen</span>
        </div>
        <p
          v-if="error"
          class="m-0 p-5 text-[13px] text-danger-text"
          data-testid="db-grid-error"
        >
          {{ error }}
        </p>
        <div
          v-else-if="data"
          class="max-h-[65vh] overflow-auto"
          :class="loading ? 'opacity-60' : ''"
        >
          <table class="w-full border-collapse text-left text-[13px]">
            <thead class="sticky top-0 z-10 bg-surface-100">
              <tr class="border-b border-line">
                <th class="px-3 py-2 font-mono text-[11px] font-normal text-ink-dim">
                  #
                </th>
                <th
                  v-for="{ c } in visible"
                  :key="c.name"
                  class="px-3 py-2 align-bottom font-normal whitespace-nowrap"
                  :aria-sort="sort === c.name ? (dir === 'desc' ? 'descending' : 'ascending') : undefined"
                >
                  <button
                    type="button"
                    class="flex cursor-pointer flex-col items-start border-0 bg-transparent p-0 text-left disabled:cursor-default"
                    :disabled="c.protected"
                    :data-col="c.name"
                    data-testid="db-col-head"
                    @click="sortBy(c.name)"
                  >
                    <span class="font-mono text-[12.5px] font-medium text-ink">
                      <EuGlyph
                        v-if="c.key === 'PRI'"
                        name="key"
                        class="mr-1"
                      /><EuGlyph
                        v-else-if="c.ref"
                        name="external"
                        class="mr-1"
                      />{{ c.name }}{{ sort === c.name ? (dir === 'desc' ? ' ↓' : ' ↑') : '' }}
                    </span>
                    <span class="font-mono text-[10.5px] text-ink-dim">{{ c.type }}{{ c.protected ? ' · geschützt' : '' }}</span>
                  </button>
                </th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="(row, ri) in data.rows"
                :key="ri"
                class="border-b border-line hover:bg-surface-200"
                data-testid="db-row"
              >
                <td class="px-3 py-1.5">
                  <button
                    type="button"
                    class="cursor-pointer border-0 bg-transparent p-0 font-mono text-[12px] text-accent-text underline-offset-2 hover:underline"
                    :aria-label="`Zeile ${(data.page - 1) * data.size + ri + 1} öffnen`"
                    data-testid="db-row-open"
                    @click="drawer = ri"
                  >
                    {{ (data.page - 1) * data.size + ri + 1 }}
                  </button>
                </td>
                <td
                  v-for="{ c, i } in visible"
                  :key="c.name"
                  class="max-w-[320px] truncate px-3 py-1.5 font-mono text-[12.5px]"
                  :class="row[i] === null ? 'text-ink-dim italic' : 'text-ink-soft'"
                  :title="c.protected ? 'geschützt' : row[i] === null ? 'NULL' : String(row[i])"
                  :data-col="c.name"
                >
                  <span
                    v-if="c.protected"
                    class="text-ink-dim not-italic"
                  >geschützt</span>
                  <button
                    v-else-if="c.ref && row[i] !== null"
                    type="button"
                    class="cursor-pointer rounded-xs border border-line-strong bg-transparent px-1.5 py-px font-mono text-[12px] text-ink-soft hover:border-accent"
                    :title="`${c.ref.table}.${c.ref.column} = ${row[i]}`"
                    data-testid="db-fk"
                    @click="follow(c.ref, row[i] ?? null)"
                  >
                    <span class="text-accent-text">{{ row[i] }}</span>{{ label(c.name, row[i] ?? null) ? ` ${label(c.name, row[i] ?? null)}` : '' }}
                  </button>
                  <template v-else>
                    {{ cellText(row[i] ?? null, c.shape) }}
                  </template>
                </td>
              </tr>
              <tr v-if="!data.rows.length">
                <td
                  :colspan="visible.length + 1"
                  class="px-4 py-6 text-[13px] text-ink-muted"
                >
                  Keine Zeilen.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div
          v-if="data"
          class="flex flex-wrap items-center gap-3 px-4 py-3 text-[12px] text-ink-muted"
        >
          <span data-testid="db-grid-range">Zeilen {{ data.total ? fmtNum((data.page - 1) * data.size + 1) : 0 }}–{{ fmtNum((data.page - 1) * data.size + data.rows.length) }} von {{ fmtNum(data.total) }}</span>
          <span class="flex-1" />
          <EuButton
            size="s"
            :disabled="data.page <= 1"
            aria-label="Vorige Seite"
            @click="go({ p: page - 1 }, false)"
          >
            ‹
          </EuButton>
          <span>Seite {{ data.page }} / {{ pages }}</span>
          <EuButton
            size="s"
            :disabled="data.page >= pages"
            aria-label="Nächste Seite"
            data-testid="db-next"
            @click="go({ p: page + 1 }, false)"
          >
            ›
          </EuButton>
          <EuInput
            v-model.number="size"
            as="select"
            size="s"
            aria-label="Zeilen je Seite"
          >
            <option :value="25">
              25
            </option>
            <option :value="50">
              50
            </option>
            <option :value="100">
              100
            </option>
            <option :value="200">
              200
            </option>
          </EuInput>
          <span>je Seite</span>
        </div>
      </EuCard>
    </div>

    <Teleport to="body">
      <div
        v-if="drawerRow && data"
        class="fixed inset-0 z-40 bg-black/40"
        @click="drawer = null"
      />
      <aside
        v-if="drawerRow && data"
        class="fixed inset-y-0 right-0 z-50 flex w-[min(560px,100%)] flex-col overflow-y-auto border-l border-line bg-surface-100"
        :aria-label="`Zeile aus ${data.table}`"
        data-testid="db-drawer"
      >
        <div class="sticky top-0 z-10 flex items-center gap-3 border-b border-line bg-surface-100 px-5 py-3">
          <div class="flex min-w-0 flex-1 flex-col">
            <EuLabel>{{ data.table.toUpperCase() }}</EuLabel>
            <b class="font-display text-[20px] text-ink">{{ pk.length === 1 ? `${pk[0]!.name.toUpperCase()} ${drawerRow[data.columns.indexOf(pk[0]!)]}` : `Zeile ${(data.page - 1) * data.size + drawer! + 1}` }}</b>
          </div>
          <EuButton
            size="s"
            aria-label="Zeile schließen"
            @click="drawer = null"
          >
            <EuGlyph name="x" />
          </EuButton>
        </div>
        <div
          v-if="memberLink || drawerKey"
          class="flex flex-wrap gap-2 px-5 pt-4"
        >
          <EuButton
            v-if="drawerKey"
            size="s"
            data-testid="db-drawer-bundle"
            @click="emit('bundle', data.table, drawerKey); drawer = null"
          >
            Alles dazu (Datensatz)
          </EuButton>
          <EuButton
            v-if="memberLink"
            size="s"
            :to="memberLink"
          >
            Personalakte öffnen <EuGlyph name="external" />
          </EuButton>
        </div>
        <dl class="m-0 flex flex-col px-5 py-3">
          <div
            v-for="(c, i) in data.columns"
            :key="c.name"
            class="grid grid-cols-[180px_minmax(0,1fr)] gap-3 border-b border-line py-2.5"
            data-testid="db-drawer-field"
          >
            <dt class="flex flex-col">
              <span class="font-mono text-[12.5px] font-medium text-ink"><EuGlyph
                v-if="c.key === 'PRI'"
                name="key"
                class="mr-1"
              />{{ c.name }}</span>
              <span class="font-mono text-[10.5px] text-ink-dim">{{ c.type }}{{ c.nullable ? ' · NULL' : '' }}</span>
            </dt>
            <dd class="m-0 min-w-0 font-mono text-[12.5px] break-words text-ink-soft">
              <div
                v-if="editable(c, drawerRow[i] ?? null)"
                class="flex flex-col gap-1"
              >
                <EuInput
                  :as="c.shape === 'long' ? 'textarea' : undefined"
                  size="s"
                  :model-value="fieldValue(c.name, drawerRow[i] ?? null).value"
                  :disabled="fieldValue(c.name, drawerRow[i] ?? null).isNull"
                  :aria-label="c.name"
                  :data-col="c.name"
                  data-testid="db-edit-field"
                  @update:model-value="(v: string | number | null | undefined) => setField(c.name, drawerRow![i] ?? null, { value: String(v ?? '') })"
                />
                <label
                  v-if="c.nullable"
                  class="flex items-center gap-1.5 text-[11px] text-ink-dim"
                >
                  <input
                    type="checkbox"
                    :checked="fieldValue(c.name, drawerRow[i] ?? null).isNull"
                    @change="setField(c.name, drawerRow![i] ?? null, { isNull: ($event.target as HTMLInputElement).checked })"
                  >
                  NULL
                </label>
              </div>
              <span
                v-else-if="c.protected"
                class="text-ink-dim"
              >geschützt</span>
              <span
                v-else-if="drawerRow[i] === null"
                class="text-ink-dim italic"
              >NULL</span>
              <button
                v-else-if="c.ref"
                type="button"
                class="cursor-pointer rounded-xs border border-line-strong bg-transparent px-1.5 py-px font-mono text-[12px] text-ink-soft hover:border-accent"
                @click="follow(c.ref, drawerRow[i] ?? null); drawer = null"
              >
                <span class="text-accent-text">{{ drawerRow[i] }}</span>{{ label(c.name, drawerRow[i] ?? null) ? ` ${label(c.name, drawerRow[i] ?? null)}` : '' }}
              </button>
              <pre
                v-else-if="isJson(drawerRow[i] ?? null)"
                class="m-0 max-h-60 overflow-auto rounded-sm bg-bg p-2 text-[11.5px] whitespace-pre-wrap"
              >{{ pretty(drawerRow[i] ?? null) }}</pre>
              <template v-else>
                {{ cellText(drawerRow[i] ?? null, c.shape) }}
              </template>
            </dd>
          </div>
        </dl>
        <div
          v-if="writeActive"
          class="sticky bottom-0 flex flex-wrap items-center gap-3 border-t border-danger-text bg-surface-100 px-5 py-3"
        >
          <span class="text-[12px] text-danger-text">Schreibmodus: {{ dirty.length ? `${dirty.length} ${dirty.length === 1 ? 'Feld' : 'Felder'} geändert` : 'Felder ändern, dann speichern' }}</span>
          <span class="flex-1" />
          <EuButton
            size="s"
            variant="ghost"
            :disabled="!dirty.length"
            @click="edits = {}"
          >
            Verwerfen
          </EuButton>
          <EuButton
            size="s"
            variant="primary"
            :disabled="!dirty.length || saving"
            data-testid="db-edit-save"
            @click="saveEdits"
          >
            Speichern
          </EuButton>
        </div>
        <div
          v-if="refs && refs.refs.length"
          class="flex flex-col gap-2 px-5 pb-5"
        >
          <EuLabel>VERWEISE AUF DIESE ZEILE</EuLabel>
          <div class="flex flex-wrap gap-2">
            <button
              v-for="r in refs.refs"
              :key="`${r.table}.${r.column}`"
              type="button"
              class="cursor-pointer rounded-xs border border-line-strong bg-transparent px-2 py-1 font-mono text-[12px] text-ink-soft hover:border-accent disabled:cursor-default disabled:opacity-50"
              :disabled="!r.count"
              data-testid="db-drawer-ref"
              @click="follow({ table: r.table, column: r.column }, drawerRow![data!.columns.indexOf(pk[0]!)] ?? null); drawer = null"
            >
              <b class="text-ink">{{ r.table }}</b>.{{ r.column }} · {{ r.count ?? '?' }}
            </button>
          </div>
          <span
            v-if="refs.more"
            class="text-[12px] text-ink-dim"
          >und {{ refs.more }} weitere Verweise</span>
        </div>
        <p class="mt-auto border-t border-line px-5 py-3 text-[12px] text-ink-dim">
          {{ writeActive ? 'Schlüssel, geschützte Spalten, Binärdaten und gekürzte Texte lassen sich hier nicht ändern.' : 'Nur lesen.' }} Lange Texte sind nach 2.000 Zeichen gekürzt, Binärdaten zeigen nur ihre Größe.
        </p>
      </aside>
    </Teleport>
  </div>
</template>
