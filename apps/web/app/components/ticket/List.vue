<script setup lang="ts">
/*
 * 09 Tickets › Liste: Tabelle der gefilterten Tickets mit wählbaren Spalten (Wahl bleibt im Browser), Sortieren per
 * Klick auf den Kopf und Massenbearbeitung für die angehakten Zeilen. Massenbearbeitung speichert je Ticket wie die
 * Schublade, also höchstens eine Nachricht je Ticket an die einreichende Person.
 */
import type { TicketField, TicketSysField } from '@eudef/domain'
import { apiError, fmtWhen } from '~/utils/format'
import { fmtDueShort, isOverdue, showField, stageVariant, ticketAgo, ticketCategory, ticketStage, ticketUpdatedAt } from '~/utils/tickets'
import type { BoardData, BoardWish } from '~/utils/wish-types'
import { WISH_KIND_PREFIX, WISH_PRIORITIES, WISH_PRIORITY_LABEL, wishKeyClass, wishPriorityClass } from '~/utils/wishes'

const props = defineProps<{ data: BoardData, visible: BoardWish[], myId: number | null }>()
const emit = defineEmits<{ open: [w: BoardWish], changed: [] }>()
const toast = useToast()
const cfg = computed(() => props.data.config)

/* ---------- Spalten ---------- */

type SortVal = string | number | null
interface Col { key: string, label: string, custom: boolean, sort: (w: BoardWish) => SortVal, field?: TicketField }
const PRIO_ORDER = [...WISH_PRIORITIES].reverse()
const sysOn = (k: TicketSysField) => cfg.value.sys[k]?.on !== false
const releaseOf = (id: number | null) => props.data.releases.find(r => r.id === id) ?? null
const epicOf = (id: number | null) => props.data.epics.find(e => e.id === id) ?? null
const compOf = (id: string | null) => cfg.value.components.find(c => c.id === id) ?? null
const stageIndex = (w: BoardWish) => cfg.value.stages.findIndex(s => s.id === ticketStage(cfg.value, w).id)

const allCols = computed<Col[]>(() => {
  const sys: (Col & { sys?: TicketSysField })[] = [
    { key: 'kind', label: 'Art', custom: false, sort: w => w.kind },
    { key: 'prio', label: 'Priorität', custom: false, sort: w => PRIO_ORDER.indexOf(w.priority) },
    { key: 'comp', label: 'Komponente', custom: false, sys: 'component', sort: w => compOf(w.component)?.name ?? null },
    { key: 'assignees', label: 'Zuständig', custom: false, sort: w => w.assignees[0]?.name ?? null },
    { key: 'epic', label: 'Epic', custom: false, sys: 'epic', sort: w => epicOf(w.epicId)?.title ?? null },
    { key: 'release', label: 'Release', custom: false, sys: 'release', sort: w => releaseOf(w.releaseId)?.name ?? null },
    { key: 'due', label: 'Fällig', custom: false, sys: 'due', sort: w => w.dueOn },
    { key: 'points', label: 'Punkte', custom: false, sys: 'points', sort: w => w.points },
    { key: 'labels', label: 'Labels', custom: false, sys: 'labels', sort: w => w.labels[0] ?? null },
    { key: 'by', label: 'Eingereicht von', custom: false, sort: w => w.by },
    { key: 'updated', label: 'Aktualisiert', custom: false, sort: w => new Date(ticketUpdatedAt(w)).getTime() },
  ]
  const custom: Col[] = cfg.value.fields.map(f => ({
    key: `cf_${f.id}`, label: f.name, custom: true, field: f, sort: w => showField(props.data, f, w.fields[f.id]) || null,
  }))
  return [...sys.filter(c => !c.sys || sysOn(c.sys)), ...custom]
})

const COLS_KEY = 'tickets-list-cols'
const DEFAULT_COLS = ['comp', 'assignees', 'prio', 'release', 'updated']
const chosen = ref<string[]>([...DEFAULT_COLS])
onMounted(() => {
  try {
    const raw = JSON.parse(localStorage.getItem(COLS_KEY) ?? 'null')
    if (Array.isArray(raw)) chosen.value = raw.filter((x): x is string => typeof x === 'string')
  }
  catch {
    // kaputter Eintrag: Standard behalten
  }
})
function toggleCol(key: string) {
  chosen.value = chosen.value.includes(key) ? chosen.value.filter(k => k !== key) : [...chosen.value, key]
  try {
    localStorage.setItem(COLS_KEY, JSON.stringify(chosen.value))
  }
  catch {
    // privater Modus: Wahl gilt nur bis zum Neuladen
  }
}
// Reihenfolge wie im Spaltenmenü, nicht wie angeklickt
const cols = computed(() => allCols.value.filter(c => chosen.value.includes(c.key)))

/* ---------- Sortieren ---------- */

const sort = ref<{ key: string, dir: 1 | -1 }>({ key: 'updated', dir: -1 })

/** Uhr für „Aktualisiert“ (minutengenau, pausiert im Hintergrund) */
const now = ref(Date.now())
useActiveInterval(() => (now.value = Date.now()), 30_000)
function sortBy(key: string) {
  sort.value = sort.value.key === key ? { key, dir: sort.value.dir === 1 ? -1 : 1 } : { key, dir: 1 }
}
const sortFn = (key: string): ((w: BoardWish) => SortVal) => {
  if (key === 'key') return w => w.key
  if (key === 'title') return w => w.title
  if (key === 'stage') return stageIndex
  return allCols.value.find(c => c.key === key)?.sort ?? (() => null)
}
const rows = computed(() => {
  const get = sortFn(sort.value.key)
  const dir = sort.value.dir
  return [...props.visible].sort((a, b) => {
    const x = get(a)
    const y = get(b)
    // leere Werte immer ans Ende, egal in welche Richtung
    if (x === null || x === '') return y === null || y === '' ? 0 : 1
    if (y === null || y === '') return -1
    const c = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'de', { numeric: true })
    return c * dir
  })
})
const arrow = (key: string) => (sort.value.key === key ? (sort.value.dir === 1 ? ' ▲' : ' ▼') : '')

/* ---------- Auswahl und Massenbearbeitung ---------- */

const sel = ref<number[]>([])
watch(() => props.visible, (list) => {
  const ids = new Set(list.map(w => w.id))
  if (sel.value.some(id => !ids.has(id))) sel.value = sel.value.filter(id => ids.has(id))
})
const allSel = computed(() => rows.value.length > 0 && rows.value.every(w => sel.value.includes(w.id)))
function toggleSel(id: number) {
  sel.value = sel.value.includes(id) ? sel.value.filter(x => x !== id) : [...sel.value, id]
}
function toggleAll() {
  sel.value = allSel.value ? [] : rows.value.map(w => w.id)
}

type BulkKind = 'stage' | 'assignee' | 'prio' | 'release' | 'epic' | 'label'
interface BulkOpt { value: string, label: string, body: Record<string, unknown>, text: string }
const bulkMenus = computed(() => {
  const out: { kind: BulkKind, label: string, opts: BulkOpt[] }[] = [
    {
      kind: 'stage', label: 'Stand',
      opts: cfg.value.stages.filter(s => s.on).map(s => ({ value: s.id, label: s.name, body: { stage: s.id }, text: `Stand → ${s.name}` })),
    },
    {
      kind: 'assignee', label: 'Zuständig',
      opts: props.data.superusers.map(u => ({ value: String(u.id), label: `${u.name}${u.id === props.myId ? ' (ich)' : ''}`, body: { addAssignee: u.id }, text: `+ Zuständig ${u.name}` })),
    },
    {
      kind: 'prio', label: 'Priorität',
      opts: PRIO_ORDER.map(p => ({ value: p, label: WISH_PRIORITY_LABEL[p], body: { priority: p }, text: `Priorität → ${WISH_PRIORITY_LABEL[p]}` })),
    },
  ]
  if (sysOn('release')) {
    out.push({
      kind: 'release', label: 'Release',
      opts: [
        { value: '', label: 'Backlog (ohne Release)', body: { releaseId: null }, text: 'Release → Backlog' },
        ...props.data.releases.filter(r => r.state !== 'live').map(r => ({ value: String(r.id), label: r.name, body: { releaseId: r.id }, text: `Release → ${r.name}` })),
      ],
    })
  }
  if (sysOn('epic')) {
    out.push({
      kind: 'epic', label: 'Epic',
      opts: [
        { value: '', label: 'Kein Epic', body: { epicId: null }, text: 'Epic entfernt' },
        ...props.data.epics.filter(e => !e.closed).map(e => ({ value: String(e.id), label: `${e.key} · ${e.title}`, body: { epicId: e.id }, text: `Epic → ${e.title}` })),
      ],
    })
  }
  if (sysOn('labels')) {
    out.push({ kind: 'label', label: '+ Label', opts: cfg.value.labels.map(l => ({ value: l, label: `#${l}`, body: { addLabel: l }, text: `+ Label #${l}` })) })
  }
  return out
})

const menu = ref<string | null>(null)
const root = ref<HTMLElement | null>(null)
function onDocClick(e: MouseEvent) {
  if (menu.value && root.value && !(e.target as HTMLElement).closest('[data-menu]')) menu.value = null
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && menu.value) menu.value = null
}
onMounted(() => {
  document.addEventListener('click', onDocClick)
  document.addEventListener('keydown', onKey)
})
onBeforeUnmount(() => {
  document.removeEventListener('click', onDocClick)
  document.removeEventListener('keydown', onKey)
})

const notify = ref(true)
const busy = ref(false)
async function applyBulk(o: BulkOpt) {
  if (busy.value || !sel.value.length) return
  busy.value = true
  menu.value = null
  try {
    const r = await $fetch<{ updated: number, notified: number, skipped?: number }>('/api/admin/tickets/bulk', { method: 'POST', body: { ids: sel.value, ...o.body, notify: notify.value } })
    const msgs = (r.notified ? ` · ${r.notified} ${r.notified === 1 ? 'Nachricht' : 'Nachrichten'}` : '')
      + (r.skipped ? ` · ${r.skipped} ausgelassen (Workflow: Wechsel nicht erlaubt oder Nachricht Pflicht)` : '')
    toast.add({ title: `${r.updated} ${r.updated === 1 ? 'Ticket' : 'Tickets'}: ${o.text}${msgs}`, color: 'success' })
    emit('changed')
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = false
  }
}

const open = (w: BoardWish) => ticketCategory(w.status) !== 'closed'
const MENU = 'absolute z-30 mt-1 flex max-h-[320px] min-w-[200px] flex-col overflow-y-auto rounded-md border border-line-control bg-surface-200 p-1 shadow-[0_10px_30px_rgb(0_0_0/0.45)]'
const ITEM = 'cursor-pointer rounded-sm border-0 bg-transparent px-2.5 py-1.5 text-left text-[13px] text-ink hover:bg-surface-300'
const TH = 'cursor-pointer border-b border-line bg-surface-200 px-2.5 py-2 text-left font-mono text-[10.5px] font-medium tracking-[0.1em] whitespace-nowrap text-ink-dim uppercase select-none hover:text-ink'
const DIM = 'text-ink-dim'
</script>

<template>
  <div
    ref="root"
    class="flex flex-col gap-2.5"
    data-testid="ticket-list"
  >
    <div class="flex flex-wrap items-center justify-between gap-2">
      <span class="text-[12.5px] text-ink-muted">{{ rows.length }} {{ rows.length === 1 ? 'Ticket' : 'Tickets' }} · Spaltenkopf anklicken sortiert · Haken für Massenbearbeitung</span>
      <div
        class="relative"
        data-menu
      >
        <EuButton
          size="s"
          :aria-expanded="menu === 'cols'"
          data-testid="ticket-list-cols"
          @click="menu = menu === 'cols' ? null : 'cols'"
        >
          Spalten <EuGlyph name="chevron-down" />
        </EuButton>
        <div
          v-if="menu === 'cols'"
          :class="[MENU, 'right-0']"
          role="group"
          aria-label="Spalten"
        >
          <label
            v-for="c in allCols"
            :key="c.key"
            class="flex cursor-pointer items-center gap-2 rounded-sm px-2.5 py-1.5 text-[13px] text-ink hover:bg-surface-300"
          >
            <input
              type="checkbox"
              class="size-4 accent-[var(--accent)]"
              :checked="chosen.includes(c.key)"
              :data-col="c.key"
              @change="toggleCol(c.key)"
            >
            <span class="flex-1">{{ c.label }}</span>
            <span
              v-if="c.custom"
              class="text-[11px] text-ink-dim"
            >eigenes Feld</span>
          </label>
        </div>
      </div>
    </div>

    <div class="overflow-x-auto rounded-md border border-line bg-surface-100">
      <table class="w-full border-collapse text-[13px]">
        <thead>
          <tr>
            <th class="w-8 border-b border-line bg-surface-200 px-2.5 py-2">
              <input
                type="checkbox"
                class="size-4 accent-[var(--accent)]"
                :checked="allSel"
                aria-label="Alle auswählen"
                data-testid="ticket-list-select-all"
                @change="toggleAll"
              >
            </th>
            <th
              :class="TH"
              :aria-sort="sort.key === 'key' ? (sort.dir === 1 ? 'ascending' : 'descending') : undefined"
              @click="sortBy('key')"
            >
              Schlüssel{{ arrow('key') }}
            </th>
            <th
              :class="TH"
              :aria-sort="sort.key === 'title' ? (sort.dir === 1 ? 'ascending' : 'descending') : undefined"
              @click="sortBy('title')"
            >
              Titel{{ arrow('title') }}
            </th>
            <th
              :class="TH"
              :aria-sort="sort.key === 'stage' ? (sort.dir === 1 ? 'ascending' : 'descending') : undefined"
              @click="sortBy('stage')"
            >
              Stand{{ arrow('stage') }}
            </th>
            <th
              v-for="c in cols"
              :key="c.key"
              :class="TH"
              :aria-sort="sort.key === c.key ? (sort.dir === 1 ? 'ascending' : 'descending') : undefined"
              @click="sortBy(c.key)"
            >
              {{ c.label }}{{ arrow(c.key) }}
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="w in rows"
            :key="w.id"
            class="[&>td]:border-b [&>td]:border-line [&>td]:px-2.5 [&>td]:py-2 [&>td]:align-middle [&>td]:whitespace-nowrap"
            :class="sel.includes(w.id) ? '[&>td]:bg-accent-soft' : 'hover:[&>td]:bg-surface-200'"
            data-testid="ticket-list-row"
            :data-key="w.key"
          >
            <td>
              <input
                type="checkbox"
                class="size-4 accent-[var(--accent)]"
                :checked="sel.includes(w.id)"
                :aria-label="`${w.key} auswählen`"
                data-testid="ticket-list-select"
                @change="toggleSel(w.id)"
              >
            </td>
            <td>
              <span
                class="font-mono text-[12px] font-medium tracking-[0.04em]"
                :class="wishKeyClass(w.kind)"
              >{{ w.key }}</span>
            </td>
            <td class="min-w-[240px] !whitespace-normal">
              <button
                type="button"
                class="cursor-pointer border-0 bg-transparent p-0 text-left text-[13px] font-semibold text-ink hover:text-accent-text"
                @click="emit('open', w)"
              >
                {{ w.title }}
              </button>
            </td>
            <td>
              <EuChip
                size="s"
                :variant="stageVariant(ticketStage(cfg, w))"
              >
                {{ ticketStage(cfg, w).name }}
              </EuChip>
            </td>
            <td
              v-for="c in cols"
              :key="c.key"
            >
              <span
                v-if="c.key === 'kind'"
                class="font-mono text-[12px]"
                :class="wishKeyClass(w.kind)"
              >{{ WISH_KIND_PREFIX[w.kind] }}</span>
              <span
                v-else-if="c.key === 'prio'"
                class="inline-flex items-center gap-1.5 text-[12px] text-ink-soft"
              ><i
                class="inline-block size-2 rounded-[1px]"
                :class="wishPriorityClass(w.priority)"
              />{{ WISH_PRIORITY_LABEL[w.priority] }}</span>
              <template v-else-if="c.key === 'comp'">
                <span
                  v-if="compOf(w.component)"
                  class="inline-flex items-center gap-1.5 text-[12px] text-ink-soft"
                ><i
                  class="inline-block size-2 rounded-full"
                  :style="{ background: compOf(w.component)!.color }"
                />{{ compOf(w.component)!.name }}</span>
                <span
                  v-else
                  :class="DIM"
                >–</span>
              </template>
              <span
                v-else-if="c.key === 'assignees'"
                :class="w.assignees.length ? 'text-ink-soft' : DIM"
              >{{ w.assignees.length ? w.assignees.map(a => a.name).join(', ') : '–' }}</span>
              <template v-else-if="c.key === 'epic'">
                <span
                  v-if="epicOf(w.epicId)"
                  class="inline-flex items-center gap-1.5 text-[12px] text-ink-soft"
                ><i
                  class="inline-block size-2 rounded-[1px]"
                  :style="{ background: epicOf(w.epicId)!.color }"
                />{{ epicOf(w.epicId)!.title }}</span>
                <span
                  v-else
                  :class="DIM"
                >–</span>
              </template>
              <span
                v-else-if="c.key === 'release'"
                :class="w.releaseId ? 'text-ink-soft' : DIM"
              >{{ releaseOf(w.releaseId)?.name ?? '–' }}</span>
              <span
                v-else-if="c.key === 'due'"
                class="font-mono text-[12px]"
                :class="!w.dueOn ? DIM : isOverdue(w.dueOn, open(w)) ? 'text-danger-text' : 'text-ink-soft'"
              >{{ w.dueOn ? fmtDueShort(w.dueOn) : '–' }}</span>
              <span
                v-else-if="c.key === 'points'"
                class="font-mono text-[12px]"
                :class="w.points === null ? DIM : 'text-ink-soft'"
              >{{ w.points ?? '–' }}</span>
              <span
                v-else-if="c.key === 'labels'"
                class="inline-flex flex-wrap gap-1"
              >
                <span
                  v-for="l in w.labels"
                  :key="l"
                  class="rounded-xs border border-line-strong px-1.5 font-mono text-[11px] text-ink-muted"
                >#{{ l }}</span>
                <span
                  v-if="!w.labels.length"
                  :class="DIM"
                >–</span>
              </span>
              <span
                v-else-if="c.key === 'by'"
                :class="w.by ? 'text-ink-soft' : DIM"
              >{{ w.by ?? '–' }}</span>
              <span
                v-else-if="c.key === 'updated'"
                class="font-mono text-[12px] text-ink-muted"
                :title="fmtWhen(ticketUpdatedAt(w))"
              >{{ ticketAgo(ticketUpdatedAt(w), now) }}</span>
              <span
                v-else-if="c.field"
                :class="showField(data, c.field, w.fields[c.field.id]) ? 'text-ink-soft' : DIM"
              >{{ showField(data, c.field, w.fields[c.field.id]) || '–' }}</span>
            </td>
          </tr>
          <tr v-if="!rows.length">
            <td
              :colspan="4 + cols.length"
              class="px-3 py-6 text-center text-[13px] text-ink-dim"
            >
              Keine Tickets für diese Filter.
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <div
      v-if="sel.length"
      class="sticky bottom-3 z-20 flex flex-wrap items-center gap-2 rounded-md border border-accent bg-surface-200 px-3 py-2.5 shadow-[0_10px_30px_rgb(0_0_0/0.45)]"
      data-testid="ticket-bulk"
    >
      <b class="text-[13px]">{{ sel.length }} ausgewählt</b>
      <span class="text-ink-dim">·</span>
      <div
        v-for="m in bulkMenus"
        :key="m.kind"
        class="relative"
        data-menu
      >
        <EuButton
          size="s"
          :disabled="busy || !m.opts.length"
          :aria-expanded="menu === m.kind"
          :data-testid="`ticket-bulk-${m.kind}`"
          @click="menu = menu === m.kind ? null : m.kind"
        >
          {{ m.label }} <EuGlyph name="chevron-down" />
        </EuButton>
        <div
          v-if="menu === m.kind"
          :class="[MENU, 'bottom-full mb-1']"
          role="menu"
          :aria-label="m.label"
        >
          <button
            v-for="o in m.opts"
            :key="o.value"
            type="button"
            role="menuitem"
            :class="ITEM"
            data-testid="ticket-bulk-option"
            :data-value="o.value"
            @click="applyBulk(o)"
          >
            {{ o.label }}
          </button>
        </div>
      </div>
      <span class="flex-1" />
      <label
        class="flex cursor-pointer items-center gap-2 text-[13px] text-ink"
        title="je Ticket höchstens eine Nachricht an die Person"
      >
        <input
          v-model="notify"
          type="checkbox"
          class="size-4 accent-[var(--accent)]"
          data-testid="ticket-bulk-notify"
        >
        Benachrichtigen
        <span class="text-[12px] text-ink-dim max-sm:hidden">(je Ticket höchstens eine Nachricht an die Person)</span>
      </label>
      <EuButton
        size="s"
        variant="ghost"
        data-testid="ticket-bulk-clear"
        @click="sel = []"
      >
        Auswahl aufheben
      </EuButton>
    </div>
  </div>
</template>
