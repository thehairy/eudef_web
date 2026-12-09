<script setup lang="ts">
/*
 * Entwicklerportal › 09 Tickets (nur Superuser): Tickets aus „Feedback & Wünsche“, Fehlerprotokoll und
 * Beta-Rückmeldungen, aufgebaut wie Jira. Reiter Board (Spalten je Stand, Zeilen wählbar), Liste (Spalten,
 * Massenbearbeitung), Backlog & Releases (Epics, Reihenfolge, Release = Deploy) und Konfiguration (Felder, Presets,
 * Komponenten & Labels, Workflow & Regeln, Vorlagen). Kopfzeile: Art, Filter, gespeicherte Filter, Suche (/), Neues Ticket (C).
 * Ein Klick öffnet das Ticket als Schublade (?t=BUG-7); dort ändert sich nichts, bevor „Speichern“ gedrückt ist.
 */
import type { TicketFilter, TicketSavedFilter, WishPriority } from '@eudef/domain'
import { apiError } from '~/utils/format'
import { newCfgId, ticketMatches } from '~/utils/tickets'
import type { BoardData, BoardWish } from '~/utils/wish-types'
import { WISH_KIND_OPTIONS, WISH_KIND_PREFIX, WISH_PRIORITIES, WISH_PRIORITY_LABEL, type WishKind, wishKeyClass } from '~/utils/wishes'

definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Tickets · Entwicklerportal · EUDEF', robots: 'noindex' })

const toast = useToast()
const route = useRoute()
const router = useRouter()
const { me } = useAuth()
const myId = computed(() => (me.value && 'member' in me.value && me.value.member ? me.value.member.id : null))
const navCount = useState('portal-wish-count', () => 0)
const { data, refresh, error } = await useFetch<BoardData>('/api/admin/wishes')
watch(() => data.value?.counts.new, n => n !== undefined && (navCount.value = n), { immediate: true })
const cfg = computed(() => data.value?.config)
const sysOn = (k: keyof BoardData['config']['sys']) => cfg.value?.sys[k]?.on !== false

/* Ansicht (?v=list …) */
type View = 'board' | 'list' | 'backlog' | 'config'
const VIEWS: View[] = ['board', 'list', 'backlog', 'config']
const view = computed<View>({
  get: () => (VIEWS.includes(route.query.v as View) ? route.query.v as View : 'board'),
  set: (v) => {
    const { v: _v, ...rest } = route.query
    router.replace({ query: v === 'board' ? rest : { ...rest, v } })
  },
})
const isOpen = (w: BoardWish) => w.status !== 'done' && w.status !== 'declined'
const tabs = computed(() => [
  { key: 'board' as const, label: `Board ${(data.value?.wishes ?? []).filter(isOpen).length}` },
  { key: 'list' as const, label: `Liste ${(data.value?.wishes ?? []).length}` },
  { key: 'backlog' as const, label: 'Backlog & Releases' },
  { key: 'config' as const, label: 'Konfiguration' },
])

/* Filter */
const kind = ref<WishKind | ''>('')
const archive = ref(false)
const search = ref('')
const emptyFilter = () => ({
  mine: false, unassigned: false, open: false,
  assignee: [] as number[], component: [] as string[], priority: [] as WishPriority[], labels: [] as string[], epic: [] as number[], release: [] as number[],
})
const f = ref(emptyFilter())
/** als TicketFilter (nur Gesetztes; Art aus der Leiste) */
const filter = computed<TicketFilter>(() => {
  const x = f.value
  const out: TicketFilter = {}
  if (x.mine) out.mine = true
  if (x.unassigned) out.unassigned = true
  if (x.open) out.open = true
  for (const k of ['assignee', 'component', 'priority', 'labels', 'epic', 'release'] as const) {
    if (x[k].length) (out as Record<string, unknown>)[k] = [...x[k]]
  }
  if (kind.value) out.kind = [kind.value]
  return out
})
const visible = computed(() => {
  const d = data.value
  if (!d) return []
  return d.wishes.filter(w => ticketMatches(d, w, filter.value, search.value, myId.value))
})
const kinds = computed(() => [
  { key: '' as const, label: 'Alle', prefix: '', n: (data.value?.wishes ?? []).filter(isOpen).length },
  ...WISH_KIND_OPTIONS.map(k => ({ key: k.key, label: k.label, prefix: WISH_KIND_PREFIX[k.key], n: (data.value?.wishes ?? []).filter(w => w.kind === k.key && isOpen(w)).length })),
])

const opts = computed(() => {
  const d = data.value
  if (!d) return null
  const people = [...d.superusers, ...d.wishes.flatMap(w => w.assignees).filter((a, i, all) => !d.superusers.some(s => s.id === a.id) && all.findIndex(b => b.id === a.id) === i)]
  return {
    assignee: people.map(p => ({ value: p.id, label: `${p.name}${p.id === myId.value ? ' (ich)' : ''}` })),
    component: d.config.components.map(c => ({ value: c.id, label: c.name })),
    priority: [...WISH_PRIORITIES].reverse().map(p => ({ value: p, label: WISH_PRIORITY_LABEL[p] })),
    labels: [...new Set([...d.config.labels, ...d.wishes.flatMap(w => w.labels)])].sort().map(l => ({ value: l, label: `#${l}` })),
    epic: d.epics.map(e => ({ value: e.id, label: `${e.key} · ${e.title}` })),
    release: d.releases.map(r => ({ value: r.id, label: r.name })),
  }
})
type ListKey = 'assignee' | 'component' | 'priority' | 'labels' | 'epic' | 'release'
const LIST_LABEL: Record<ListKey, string> = { assignee: 'Zuständig', component: 'Komponente', priority: 'Priorität', labels: 'Label', epic: 'Epic', release: 'Release' }
function clearKey(k: ListKey | 'mine' | 'unassigned' | 'open') {
  f.value = { ...f.value, [k]: emptyFilter()[k] }
}
const chips = computed(() => {
  const o = opts.value
  if (!o) return []
  const out: { key: string, text: string, clear: () => void }[] = []
  for (const k of Object.keys(LIST_LABEL) as ListKey[]) {
    const vals = f.value[k] as (string | number)[]
    if (!vals.length) continue
    const names = vals.map(v => (o[k] as { value: string | number, label: string }[]).find(x => x.value === v)?.label ?? String(v))
    out.push({ key: k, text: `${LIST_LABEL[k]} = ${names.join(' oder ')}`, clear: () => clearKey(k) })
  }
  if (f.value.mine) out.push({ key: 'mine', text: 'Mir zugewiesen', clear: () => clearKey('mine') })
  if (f.value.unassigned) out.push({ key: 'unassigned', text: 'Ohne Zuständige', clear: () => clearKey('unassigned') })
  if (f.value.open) out.push({ key: 'open', text: 'Nur offene', clear: () => clearKey('open') })
  return out
})
const anyFilter = computed(() => chips.value.length > 0)

/* Gespeicherte Filter: eigene und geteilte (Konfiguration › filters) */
const savedOpen = ref(false)
const savedRoot = ref<HTMLElement | null>(null)
const savedFilters = computed(() => (cfg.value?.filters ?? []).filter(x => x.ownerId === null || x.ownerId === myId.value))
function applyFilter(x: TicketFilter) {
  const e = emptyFilter()
  f.value = {
    ...e, mine: !!x.mine, unassigned: !!x.unassigned, open: !!x.open,
    assignee: [...(x.assignee ?? [])], component: [...(x.component ?? [])], priority: [...(x.priority ?? [])],
    labels: [...(x.labels ?? [])], epic: [...(x.epic ?? [])], release: [...(x.release ?? [])],
  }
  kind.value = x.kind?.length === 1 ? x.kind[0]! : ''
  savedOpen.value = false
}
const naming = ref<null | { name: string, shared: boolean }>(null)
const savingFilter = ref(false)
async function putFilters(filters: TicketSavedFilter[]) {
  if (!cfg.value) return
  savingFilter.value = true
  try {
    await $fetch('/api/admin/tickets/config', { method: 'PUT', body: { ...cfg.value, filters } })
    await refresh()
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    savingFilter.value = false
  }
}
async function saveFilter() {
  const n = naming.value
  if (!n || !n.name.trim() || !cfg.value) return
  const { kind: k, ...rest } = filter.value
  await putFilters([...cfg.value.filters, { id: newCfgId('flt'), name: n.name.trim().slice(0, 60), ownerId: n.shared ? null : myId.value, filter: { ...rest, ...(k ? { kind: k } : {}) } }])
  toast.add({ title: `Filter „${n.name.trim()}“ gespeichert${n.shared ? ' (für alle Superuser)' : ''}`, color: 'success' })
  naming.value = null
}
async function deleteFilter(id: string) {
  if (!cfg.value) return
  await putFilters(cfg.value.filters.filter(x => x.id !== id))
}
function onDocDown(e: Event) {
  if (savedOpen.value && savedRoot.value && !savedRoot.value.contains(e.target as Node)) savedOpen.value = false
}

/* Ticket öffnen (auch per ?t=BUG-7 aus Benachrichtigungen) */
const selId = ref<number | null>(null)
const sel = computed(() => data.value?.wishes.find(w => w.id === selId.value) ?? null)
function open(w: BoardWish) {
  selId.value = w.id
  router.replace({ query: { ...route.query, t: w.key } })
}
function openKey(key: string) {
  const up = key.toUpperCase()
  const w = data.value?.wishes.find(x => x.key === up || x.formerKey === up)
  if (w) open(w)
  else toast.add({ title: `${key} nicht gefunden.`, color: 'warning' })
}
function close() {
  selId.value = null
  const { t: _t, ...rest } = route.query
  router.replace({ query: rest })
}
watch([() => route.query.t, data], ([t]) => {
  if (typeof t !== 'string' || !data.value) return
  const up = t.toUpperCase()
  const w = data.value.wishes.find(x => x.key === up || x.formerKey === up)
  if (w) selId.value = w.id
}, { immediate: true })
const drawer = ref<{ tryClose: () => void } | null>(null)
function toConfig() {
  close()
  view.value = 'config'
}

/* Neues Ticket */
const creating = ref(false)
const createDialog = ref<{ tryClose: () => void } | null>(null)
async function onCreated(key: string) {
  creating.value = false
  await refresh()
  const w = data.value?.wishes.find(x => x.key === key)
  if (w) open(w)
}

/* Tastatur: C = neues Ticket, / = suchen, Escape schließt */
const searchBox = ref<{ $el?: HTMLElement } | null>(null)
function typing(e: KeyboardEvent) {
  const t = e.target as HTMLElement | null
  return !!t && (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName))
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    if (savedOpen.value) savedOpen.value = false
    else if (naming.value) naming.value = null
    else if (creating.value) createDialog.value?.tryClose()
    else if (selId.value) drawer.value?.tryClose()
    return
  }
  if (e.ctrlKey || e.metaKey || e.altKey || typing(e) || creating.value || selId.value) return
  if (e.key === 'c' || e.key === 'C') {
    e.preventDefault()
    creating.value = true
  }
  else if (e.key === '/') {
    e.preventDefault()
    const el = searchBox.value?.$el
    ;(el instanceof HTMLInputElement ? el : el?.querySelector('input'))?.focus()
  }
}
onMounted(() => {
  document.addEventListener('keydown', onKey)
  document.addEventListener('pointerdown', onDocDown, true)
})
onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKey)
  document.removeEventListener('pointerdown', onDocDown, true)
})
</script>

<template>
  <PortalPage title="Tickets">
    <EuCard
      v-if="error"
      class="p-6 text-ink-muted"
    >
      Nur Superuser.
    </EuCard>
    <div
      v-else-if="data && cfg"
      class="flex flex-col gap-4"
      data-testid="admin-wishes"
    >
      <EuTabs
        v-model="view"
        :items="tabs"
        label="Ansicht"
        testid-prefix="ticket-tab-"
      />

      <template v-if="view !== 'config'">
        <div class="flex flex-wrap items-center gap-2">
          <div
            class="inline-flex flex-wrap overflow-hidden rounded-sm border border-line-control"
            role="group"
            aria-label="Art"
          >
            <button
              v-for="k in kinds"
              :key="k.key"
              type="button"
              class="min-h-9 px-3 text-[13px] font-semibold"
              :class="kind === k.key ? 'bg-surface-300 text-ink' : 'text-ink-muted'"
              :aria-pressed="kind === k.key"
              :data-testid="`wish-kind-filter-${k.key || 'all'}`"
              @click="kind = k.key"
            >
              <span
                v-if="k.prefix"
                class="font-mono text-[12px]"
                :class="wishKeyClass(k.key as WishKind)"
              >{{ k.prefix }}</span> {{ k.label }} <span class="font-mono text-ink-dim">{{ k.n }}</span>
            </button>
          </div>
          <EuButton
            size="s"
            :aria-pressed="f.mine"
            data-testid="ticket-filter-mine"
            @click="f.mine = !f.mine"
          >
            Nur mir zugewiesen
          </EuButton>
          <template v-if="opts">
            <TicketFilterMenu
              v-model="f.assignee"
              label="Zuständig"
              :options="opts.assignee"
              testid="ticket-filter-assignee"
            />
            <TicketFilterMenu
              v-if="sysOn('component')"
              v-model="f.component"
              label="Komponente"
              :options="opts.component"
              testid="ticket-filter-component"
            />
            <TicketFilterMenu
              v-model="f.priority"
              label="Priorität"
              :options="opts.priority"
              testid="ticket-filter-priority"
            />
            <TicketFilterMenu
              v-if="sysOn('labels')"
              v-model="f.labels"
              label="Label"
              :options="opts.labels"
              testid="ticket-filter-labels"
            />
            <TicketFilterMenu
              v-if="sysOn('epic')"
              v-model="f.epic"
              label="Epic"
              :options="opts.epic"
              testid="ticket-filter-epic"
            />
            <TicketFilterMenu
              v-if="sysOn('release')"
              v-model="f.release"
              label="Release"
              :options="opts.release"
              testid="ticket-filter-release"
            />
          </template>
          <div
            ref="savedRoot"
            class="relative"
          >
            <EuButton
              size="s"
              variant="ghost"
              :aria-expanded="savedOpen"
              data-testid="ticket-saved-filters"
              @click="savedOpen = !savedOpen"
            >
              ★ Gespeicherte Filter <span class="text-ink-dim">▾</span>
            </EuButton>
            <div
              v-if="savedOpen"
              class="absolute top-full left-0 z-30 mt-1 flex max-h-96 min-w-64 flex-col overflow-y-auto rounded-md border border-line-control bg-surface-200 p-1 shadow-lg"
              role="menu"
              data-testid="ticket-saved-filters-menu"
            >
              <p
                v-if="!savedFilters.length"
                class="m-0 px-2 py-1.5 text-[12px] text-ink-dim"
              >
                Noch keine. Filter setzen und „Als Filter speichern“.
              </p>
              <div
                v-for="s in savedFilters"
                :key="s.id"
                class="flex items-center gap-1 rounded-xs hover:bg-surface-300"
              >
                <button
                  type="button"
                  class="flex-1 px-2 py-1.5 text-left text-[13px] text-ink-soft"
                  role="menuitem"
                  :data-testid="`ticket-saved-${s.id}`"
                  @click="applyFilter(s.filter)"
                >
                  {{ s.name }}<span
                    v-if="s.ownerId === null"
                    class="text-[11px] text-ink-dim"
                  > · für alle</span>
                </button>
                <button
                  v-if="s.ownerId === myId || s.ownerId === null"
                  type="button"
                  class="grid size-7 place-items-center rounded-xs text-ink-dim hover:text-danger-text"
                  :aria-label="`Filter ${s.name} löschen`"
                  :disabled="savingFilter"
                  @click="deleteFilter(s.id)"
                >
                  <EuGlyph name="trash" />
                </button>
              </div>
            </div>
          </div>
          <EuInput
            ref="searchBox"
            v-model="search"
            size="s"
            type="search"
            placeholder="Suchen: Titel, Name, BUG-7, #231, Label …  ( / )"
            class="ml-auto w-[min(330px,100%)]"
            aria-label="Suchen"
            data-testid="ticket-search"
          />
          <EuButton
            size="s"
            variant="primary"
            data-testid="wish-create"
            @click="creating = true"
          >
            + Neues Ticket <span class="font-mono text-[10px] opacity-70">C</span>
          </EuButton>
        </div>

        <div
          v-if="anyFilter"
          class="-mt-1 flex flex-wrap items-center gap-1.5"
        >
          <span
            v-for="c in chips"
            :key="c.key"
            class="inline-flex items-center gap-1 rounded-full border border-line-strong bg-surface-200 py-0.5 pr-1 pl-2.5 text-[12px] text-ink-soft"
            data-testid="ticket-filter-chip"
          >
            {{ c.text }}
            <button
              type="button"
              class="grid size-5 place-items-center rounded-full text-ink-muted hover:bg-surface-300 hover:text-ink"
              :aria-label="`Filter ${c.text} entfernen`"
              @click="c.clear()"
            ><EuGlyph name="x" /></button>
          </span>
          <template v-if="anyFilter">
            <EuButton
              size="s"
              variant="ghost"
              data-testid="ticket-filter-clear"
              @click="f = emptyFilter()"
            >
              Alle Filter entfernen
            </EuButton>
            <EuButton
              v-if="!naming"
              size="s"
              variant="ghost"
              data-testid="ticket-filter-save"
              @click="naming = { name: '', shared: false }"
            >
              ★ Als Filter speichern
            </EuButton>
            <span
              v-else
              class="inline-flex flex-wrap items-center gap-2"
            >
              <EuInput
                v-model="naming.name"
                size="s"
                maxlength="60"
                placeholder="Name des Filters"
                aria-label="Name des Filters"
                data-testid="ticket-filter-name"
                @keydown.enter.prevent="saveFilter"
              />
              <label class="inline-flex items-center gap-1.5 text-[12px] text-ink-soft">
                <EuCheck
                  class="size-4"
                  :checked="naming.shared"
                  @change="naming.shared = ($event.target as HTMLInputElement).checked"
                /> für alle Superuser
              </label>
              <EuButton
                size="s"
                variant="primary"
                :disabled="!naming.name.trim() || savingFilter"
                data-testid="ticket-filter-name-save"
                @click="saveFilter"
              >
                Speichern
              </EuButton>
              <EuButton
                size="s"
                variant="ghost"
                @click="naming = null"
              >
                Abbrechen
              </EuButton>
            </span>
          </template>
        </div>
      </template>

      <p
        v-if="!data.wishes.length && view !== 'config'"
        class="m-0 rounded-md border border-dashed border-line-strong p-5 text-[14px] text-ink-muted"
      >
        Noch keine Tickets. Mitglieder reichen über den Knopf „Feedback“ im Seitenkopf ein, Superuser legen mit „Neues Ticket“ direkt an.
      </p>

      <TicketBoard
        v-if="view === 'board'"
        v-model:archive="archive"
        :data="data"
        :visible="visible"
        :my-id="myId"
        :sel-id="selId"
        @open="open"
        @changed="refresh()"
      />
      <TicketList
        v-else-if="view === 'list'"
        :data="data"
        :visible="visible"
        :my-id="myId"
        @open="open"
        @changed="refresh()"
      />
      <TicketBacklog
        v-else-if="view === 'backlog'"
        :data="data"
        :visible="visible"
        :my-id="myId"
        @open="open"
        @changed="refresh()"
      />
      <TicketConfig
        v-else
        :data="data"
        :my-id="myId"
        @saved="refresh()"
      />
    </div>

    <Teleport to="body">
      <template v-if="sel && data">
        <div
          class="fixed inset-0 z-40 bg-black/50"
          aria-hidden="true"
          @click="drawer?.tryClose()"
        />
        <WishTicketDrawer
          ref="drawer"
          :wish="sel"
          :data="data"
          :my-id="myId"
          @close="close"
          @saved="refresh()"
          @deleted="close(); refresh()"
          @open="openKey"
          @config="toConfig"
        />
      </template>

      <WishCreateDialog
        v-if="creating && data"
        ref="createDialog"
        :data="data"
        :superusers="data.superusers"
        :my-id="myId"
        @close="creating = false"
        @created="onCreated"
      />
    </Teleport>
  </PortalPage>
</template>
