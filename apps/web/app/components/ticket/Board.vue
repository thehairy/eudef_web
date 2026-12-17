<script setup lang="ts">
/*
 * 09 Tickets › Board: eine Spalte je Stand der Konfiguration (WIP-Grenze im Kopf), optional Zeilen (Swimlanes) nach
 * Zuständig, Epic, Komponente oder Priorität; die Wahl bleibt im Browser. Ziehen in eine andere Spalte öffnet den
 * Dialog „Verschieben“ mit optionaler Nachricht (eine Benachrichtigung); offene Pflichtpunkte der Checkliste fragen
 * dort nur nach („Trotzdem verschieben“). Geschlossene Spalten zeigen ohne „Archiv“ nur die 10 zuletzt geschlossenen
 * Tickets („+ N weitere“ klappt die Spalte bis zum Neuladen auf). Spalten lassen sich ausblenden (Auge im Kopf); welche,
 * bleibt im Browser.
 */
import { apiError } from '~/utils/format'
import {
  allowedTargets, checkMove, fmtDueShort, isOverdue, openRequiredFor, stageVariant, workflowFor, ticketAge, ticketInitials, type TicketStage, ticketStage,
} from '~/utils/tickets'
import type { BoardData, BoardWish } from '~/utils/wish-types'
import { WISH_PRIORITIES, WISH_PRIORITY_LABEL, WISH_PULL_LABEL, wishKeyClass, wishPriorityClass, wishPullVariant } from '~/utils/wishes'

const props = defineProps<{ data: BoardData, visible: BoardWish[], myId: number | null, selId: number | null }>()
const emit = defineEmits<{ open: [w: BoardWish], changed: [] }>()
const archive = defineModel<boolean>('archive', { required: true })
const toast = useToast()

type TicketLaneGroup = 'none' | 'assignee' | 'epic' | 'comp' | 'prio'
/** geschlossene Spalten zeigen ohne „Archiv“ nur so viele zuletzt geschlossene Tickets */
const CLOSED_LIMIT = 10
const cfg = computed(() => props.data.config)
const sysOn = (k: keyof BoardData['config']['sys']) => cfg.value.sys[k]?.on !== false
const stageOfW = (w: BoardWish) => ticketStage(cfg.value, w)
const closed = (st: TicketStage) => st.base === 'done' || st.base === 'declined'
const isOpen = (w: BoardWish) => w.status !== 'done' && w.status !== 'declined'
const closedAt = (w: BoardWish) => new Date(w.statusChangedAt ?? w.createdAt).getTime()
/** aufgeklappte geschlossene Spalten (nur bis zum Neuladen) */
const expanded = ref(new Set<string>())
/** je geschlossener Spalte die Tickets, die wegen der Grenze nicht gezeigt werden */
const overflow = computed(() => {
  const out = new Map<string, Set<number>>()
  if (archive.value) return out
  for (const st of cfg.value.stages) {
    if (!closed(st) || expanded.value.has(st.id)) continue
    const rest = props.visible.filter(w => stageOfW(w).id === st.id).sort((a, b) => closedAt(b) - closedAt(a)).slice(CLOSED_LIMIT)
    if (rest.length) out.set(st.id, new Set(rest.map(w => w.id)))
  }
  return out
})
const recent = (w: BoardWish) => !overflow.value.get(stageOfW(w).id)?.has(w.id)
function expand(st: TicketStage) {
  expanded.value = new Set([...expanded.value, st.id])
}

/* ausgeblendete Spalten (bleiben im Browser) */
const HIDDEN_KEY = 'tickets-board-hidden'
const hiddenCols = ref<string[]>([])
onMounted(() => {
  try {
    const v = JSON.parse(localStorage.getItem(HIDDEN_KEY) ?? '[]')
    if (Array.isArray(v)) hiddenCols.value = v.filter((x): x is string => typeof x === 'string')
  }
  catch { /* kaputter Eintrag: alles zeigen */ }
})
watch(hiddenCols, v => localStorage.setItem(HIDDEN_KEY, JSON.stringify(v)))
const hideCol = (st: TicketStage) => (hiddenCols.value = [...hiddenCols.value, st.id])
const showCol = (id: string) => (hiddenCols.value = hiddenCols.value.filter(x => x !== id))
const hiddenStages = computed(() => cfg.value.stages.filter(s => s.on && hiddenCols.value.includes(s.id)))

/* Zeilen (Swimlanes) */
const GROUPS: { key: TicketLaneGroup, label: string }[] = [
  { key: 'none', label: 'Keine' }, { key: 'assignee', label: 'Zuständig' }, { key: 'epic', label: 'Epic' }, { key: 'comp', label: 'Komponente' }, { key: 'prio', label: 'Priorität' },
]
const groups = computed(() => GROUPS.filter(g => (g.key !== 'epic' || sysOn('epic')) && (g.key !== 'comp' || sysOn('component'))))
const GROUP_KEY = 'tickets-board-group'
const group = ref<TicketLaneGroup>('none')
onMounted(() => {
  const g = localStorage.getItem(GROUP_KEY)
  if (g && GROUPS.some(x => x.key === g)) group.value = g as TicketLaneGroup
})
watch(group, g => localStorage.setItem(GROUP_KEY, g))

interface Lane { key: string, label: string, color?: string, items: BoardWish[] }
const lanes = computed<Lane[]>(() => {
  const list = props.visible
  function by<K>(keyOf: (w: BoardWish) => K, order: K[], label: (k: K) => string, color?: (k: K) => string | undefined): Lane[] {
    return order.map(k => ({ key: String(k ?? '–'), label: label(k), color: color?.(k), items: list.filter(w => keyOf(w) === k) })).filter(l => l.items.length)
  }
  switch (group.value) {
    case 'epic':
      return by(w => w.epicId, [...props.data.epics.map(e => e.id), null], k => (k === null ? 'Ohne Epic' : `${props.data.epics.find(e => e.id === k)?.title} · ${props.data.epics.find(e => e.id === k)?.key}`), k => props.data.epics.find(e => e.id === k)?.color)
    case 'comp':
      return by(w => w.component, [...cfg.value.components.map(c => c.id), null], k => cfg.value.components.find(c => c.id === k)?.name ?? 'Ohne Komponente', k => cfg.value.components.find(c => c.id === k)?.color)
    case 'prio':
      return by(w => w.priority, [...WISH_PRIORITIES].reverse(), k => WISH_PRIORITY_LABEL[k])
    case 'assignee': {
      const ids = [...new Set(list.flatMap(w => w.assignees.map(a => a.id)))]
      const order = [...(props.myId !== null && ids.includes(props.myId) ? [props.myId] : []), ...ids.filter(id => id !== props.myId), null]
      return by(w => w.assignees[0]?.id ?? null, order, k => (k === null ? 'Niemand zuständig' : `${list.flatMap(w => w.assignees).find(a => a.id === k)?.name ?? '?'}${k === props.myId ? ' (ich)' : ''}`))
    }
    default:
      return [{ key: '', label: '', items: list }]
  }
})

const columns = computed(() => cfg.value.stages.filter(s => s.on && !hiddenCols.value.includes(s.id)))
const inCol = (items: BoardWish[], st: TicketStage) => items.filter(w => stageOfW(w).id === st.id)
const colCount = (st: TicketStage) => inCol(props.visible, st).length
const hidden = (st: TicketStage) => overflow.value.get(st.id)?.size ?? 0

/* Karten */
const compOf = (id: string | null) => cfg.value.components.find(c => c.id === id) ?? null
const epicOf = (id: number | null) => props.data.epics.find(e => e.id === id) ?? null
const blocked = (w: BoardWish) => w.links.some(l => l.view === 'blockedBy' && l.status !== 'done' && l.status !== 'declined')
const comments = (w: BoardWish) => w.entries.filter(e => e.type === 'comment').length

/* Ziehen und Ablegen → Dialog „Verschieben“ */
const dragId = ref<number | null>(null)
const over = ref<string | null>(null)
function onDragStart(e: DragEvent, w: BoardWish) {
  dragId.value = w.id
  e.dataTransfer?.setData('text/plain', w.key)
  if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move'
}
/** Workflow streng: nur diese Spalten nehmen die gezogene Karte an */
const dragAllowed = computed(() => {
  const w = props.data.wishes.find(x => x.id === dragId.value)
  return w ? allowedTargets(cfg.value, workflowFor(cfg.value, w.kind), stageOfW(w).id) : null
})
const dropOk = (st: TicketStage) => !dragAllowed.value || dragAllowed.value.includes(st.id)
function onDrop(st: TicketStage) {
  over.value = null
  const w = props.data.wishes.find(x => x.id === dragId.value)
  const ok = dropOk(st)
  dragId.value = null
  if (!w || stageOfW(w).id === st.id) return
  if (!ok) {
    toast.add({ title: checkMove(cfg.value, w.kind, stageOfW(w).id, st.id, { publicComment: true, hasMember: false }).error ?? 'Wechsel nicht erlaubt.', color: 'warning' })
    return
  }
  move.value = { wish: w, to: st, comment: '', notify: !!w.by }
}
const move = ref<{ wish: BoardWish, to: TicketStage, comment: string, notify: boolean } | null>(null)
const moveHasMember = computed(() => !!move.value?.wish.by && move.value.wish.memberId !== props.myId)
const moveCheck = computed(() => (move.value
  ? checkMove(cfg.value, move.value.wish.kind, stageOfW(move.value.wish).id, move.value.to.id, { publicComment: !!move.value.comment.trim(), hasMember: moveHasMember.value })
  : null))
const moveNeedsComment = computed(() => !!move.value && checkMove(cfg.value, move.value.wish.kind, stageOfW(move.value.wish).id, move.value.to.id, { publicComment: false, hasMember: moveHasMember.value }).needsComment)
/** Rückfrage: Nachricht ist Pflicht und geht immer raus */
watch(moveNeedsComment, (v) => {
  if (v && move.value) move.value.notify = true
})
const waitDays = (w: BoardWish) => Math.floor((Date.now() - new Date(w.stageChangedAt).getTime()) / 86400_000)
const repliedStage = (w: BoardWish) => workflowFor(cfg.value, w.kind).replyTo === stageOfW(w).id
const moveOpenReq = computed(() => (move.value ? openRequiredFor(move.value.wish.checklist, move.value.to) : []))
const moveSees = computed(() => !!move.value && (move.value.to.base !== move.value.wish.status || !!move.value.comment.trim()))
const moving = ref(false)
async function doMove() {
  const m = move.value
  if (!m) return
  moving.value = true
  try {
    const body = { stage: m.to.id, comment: m.comment.trim() || undefined, notify: m.notify, transition: moveCheck.value?.transition?.id }
    const r = await $fetch<{ notified: boolean }>(`/api/admin/wishes/${m.wish.id}`, { method: 'PATCH', body })
    toast.add({ title: `${m.wish.key} → ${m.to.name}${r.notified ? ` · 1 Benachrichtigung an ${m.wish.by}` : ' · ohne Benachrichtigung'}`, color: 'success' })
    move.value = null
    emit('changed')
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    moving.value = false
  }
}
const movePh = (st: TicketStage) => (st.base === 'declined' ? 'z. B. warum nicht' : st.base === 'done' ? 'z. B. Ist seit heute live.' : 'z. B. Kommt mit dem nächsten Update.')
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && move.value) {
    e.stopPropagation()
    move.value = null
  }
}
onMounted(() => document.addEventListener('keydown', onKey, true))
onBeforeUnmount(() => document.removeEventListener('keydown', onKey, true))
</script>

<template>
  <div class="flex flex-col gap-3">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="flex items-center gap-2">
        <EuLabel>ZEILEN</EuLabel>
        <div
          class="inline-flex flex-wrap overflow-hidden rounded-sm border border-line-control"
          role="group"
          aria-label="Zeilen"
        >
          <button
            v-for="g in groups"
            :key="g.key"
            type="button"
            class="min-h-8 px-2.5 text-[12px] font-semibold"
            :class="group === g.key ? 'bg-surface-300 text-ink' : 'text-ink-muted'"
            :aria-pressed="group === g.key"
            :data-testid="`ticket-lanes-${g.key}`"
            @click="group = g.key"
          >
            {{ g.label }}
          </button>
        </div>
      </div>
      <span class="flex items-center gap-3">
        <span class="text-[12px] text-ink-dim">Ziehen ändert den Stand · Klick öffnet · <span class="font-mono">C</span> neues Ticket · <span class="font-mono">/</span> suchen</span>
        <EuButton
          size="s"
          :aria-pressed="archive"
          data-testid="wish-archive"
          @click="archive = !archive"
        >
          Archiv
        </EuButton>
      </span>
    </div>
    <div
      v-if="hiddenStages.length"
      class="flex flex-wrap items-center gap-2"
      data-testid="ticket-hidden-cols"
    >
      <span class="text-[12px] text-ink-dim">Ausgeblendet:</span>
      <button
        v-for="st in hiddenStages"
        :key="st.id"
        type="button"
        class="inline-flex min-h-7 items-center gap-1.5 rounded-sm border border-line-control px-2 text-[12px] font-semibold text-ink-muted hover:text-ink"
        :title="`Spalte „${st.name}“ wieder zeigen`"
        :data-testid="`ticket-col-show-${st.id}`"
        @click="showCol(st.id)"
      >
        {{ st.name }} <EuGlyph name="x" />
      </button>
    </div>

    <div
      class="grid items-start gap-x-3 gap-y-2 overflow-x-auto pb-1.5"
      :style="{ gridTemplateColumns: `repeat(${columns.length}, minmax(220px, 1fr))` }"
      data-testid="wish-board"
    >
      <div
        v-for="st in columns"
        :key="`h-${st.id}`"
        class="flex items-center gap-2 rounded-t-md border border-b-0 border-line bg-surface-100 px-3 py-2.5"
      >
        <EuChip
          size="s"
          :variant="stageVariant(st)"
        >
          {{ st.name }}
        </EuChip>
        <span class="font-mono text-[12px] text-ink-dim">{{ colCount(st) }}</span>
        <span
          v-if="st.wip"
          class="ml-auto font-mono text-[11px]"
          :class="colCount(st) > st.wip ? 'font-semibold text-danger-text' : 'text-ink-dim'"
          :title="`WIP-Grenze ${st.wip}`"
          :data-testid="`ticket-wip-${st.id}`"
        >{{ colCount(st) }}/{{ st.wip }}</span>
        <span
          v-else-if="hidden(st)"
          class="ml-auto text-[11px] text-ink-dim"
        >letzte {{ CLOSED_LIMIT }}</span>
        <button
          type="button"
          class="text-ink-dim hover:text-ink"
          :class="st.wip || hidden(st) ? '' : 'ml-auto'"
          :title="`Spalte „${st.name}“ ausblenden`"
          :aria-label="`Spalte „${st.name}“ ausblenden`"
          :data-testid="`ticket-col-hide-${st.id}`"
          @click="hideCol(st)"
        >
          <EuGlyph name="eye-off" />
        </button>
      </div>

      <template
        v-for="lane in lanes"
        :key="`l-${lane.key}`"
      >
        <div
          v-if="lane.label"
          class="sticky left-0 flex items-center gap-2 pt-2 text-[13px] font-semibold text-ink-soft"
          style="grid-column: 1 / -1"
          data-testid="ticket-lane"
        >
          <span
            v-if="lane.color"
            class="inline-block size-2.5 rounded-xs"
            :style="{ background: lane.color }"
          />{{ lane.label }} <span class="font-mono text-[12px] text-ink-dim">{{ lane.items.length }}</span>
        </div>
        <section
          v-for="st in columns"
          :key="`${lane.key}-${st.id}`"
          class="flex min-h-24 flex-col border"
          :class="[
            over === `${lane.key}|${st.id}` && dropOk(st) ? 'border-accent bg-accent-soft' : 'border-line bg-surface-100',
            !dropOk(st) ? 'opacity-40' : '',
            lane.label ? 'rounded-md' : 'min-h-[300px] rounded-b-md',
            st.wip && colCount(st) > st.wip ? 'border-t-danger-text' : '',
          ]"
          :aria-label="lane.label ? `${st.name} · ${lane.label}` : st.name"
          :data-testid="`wish-col-${st.id}`"
          @dragover.prevent="over = `${lane.key}|${st.id}`"
          @dragleave="over === `${lane.key}|${st.id}` && (over = null)"
          @drop.prevent="onDrop(st)"
        >
          <div class="flex flex-col gap-2 p-2.5">
            <button
              v-for="w in inCol(lane.items, st).filter(recent)"
              :key="w.id"
              type="button"
              draggable="true"
              class="flex w-full cursor-grab flex-col gap-2 rounded-sm border bg-surface-200 px-3 py-2.5 text-left select-none hover:border-line-control [&_*]:pointer-events-none"
              :class="[selId === w.id ? 'border-accent ring-1 ring-accent' : 'border-line', w.status === 'new' || w.memberReplied ? 'border-l-[3px] border-l-accent' : '', dragId === w.id ? 'opacity-50' : '']"
              :style="sysOn('epic') && epicOf(w.epicId) && !(w.status === 'new' || w.memberReplied) ? { borderLeft: `3px solid ${epicOf(w.epicId)!.color}` } : undefined"
              data-testid="wish-card"
              :data-key="w.key"
              @dragstart="onDragStart($event, w)"
              @dragend="dragId = null; over = null"
              @click="emit('open', w)"
            >
              <span class="flex items-center gap-2">
                <span
                  class="font-mono text-[12px] font-medium tracking-[0.04em] whitespace-nowrap"
                  :class="wishKeyClass(w.kind)"
                >{{ w.key }}</span>
                <EuGlyph
                  v-if="blocked(w)"
                  name="ban"
                  class="text-danger-text"
                  title="wird blockiert"
                />
                <EuChip
                  v-if="w.memberReplied"
                  size="s"
                  variant="ok"
                >
                  {{ repliedStage(w) ? 'ANTWORT' : 'NACHFRAGE' }}
                </EuChip>
                <EuChip
                  v-else-if="stageOfW(w).wait"
                  size="s"
                  variant="gold"
                  :title="`Wartet seit ${waitDays(w)} Tagen auf ${w.by ?? 'die Person'}`"
                  data-testid="wish-card-waiting"
                >
                  WARTET {{ waitDays(w) }}T
                </EuChip>
                <span class="ml-auto inline-flex items-center gap-1 font-mono text-[11px] text-ink-muted">
                  <i
                    class="inline-block size-2 rounded-[1px]"
                    :class="wishPriorityClass(w.priority)"
                  />{{ WISH_PRIORITY_LABEL[w.priority] }}
                </span>
              </span>
              <span class="text-[14px] leading-snug font-semibold">{{ w.title }}</span>
              <span
                v-if="(sysOn('component') && w.component) || (sysOn('epic') && w.epicId) || (sysOn('labels') && w.labels.length)"
                class="flex flex-wrap gap-1"
              >
                <span
                  v-if="sysOn('component') && compOf(w.component)"
                  class="inline-flex items-center gap-1 rounded-xs border border-line-strong px-1.5 text-[11px] text-ink-soft"
                ><i
                  class="inline-block size-1.5 rounded-full"
                  :style="{ background: compOf(w.component)!.color }"
                />{{ compOf(w.component)!.name }}</span>
                <span
                  v-if="sysOn('epic') && epicOf(w.epicId)"
                  class="rounded-xs px-1.5 text-[11px] font-semibold"
                  :style="{ color: epicOf(w.epicId)!.color, background: `${epicOf(w.epicId)!.color}22` }"
                >{{ epicOf(w.epicId)!.title }}</span>
                <template v-if="sysOn('labels')">
                  <span
                    v-for="l in w.labels"
                    :key="l"
                    class="rounded-xs border border-dashed border-line-strong px-1.5 font-mono text-[10px] text-ink-muted"
                  >#{{ l }}</span>
                </template>
              </span>
              <span
                v-if="w.pulls.length"
                class="flex flex-wrap gap-1"
              >
                <EuChip
                  v-for="p in w.pulls"
                  :key="p.number"
                  size="s"
                  :variant="wishPullVariant(p.state)"
                >#{{ p.number }} · {{ WISH_PULL_LABEL[p.state] }}</EuChip>
              </span>
              <span class="flex items-center gap-2 text-[12px] text-ink-muted">
                <span
                  v-if="sysOn('subtasks') && w.checklist.length"
                  class="inline-flex shrink-0 items-center gap-0.5 font-mono"
                  :class="w.checklist.every(x => x.d) && 'text-ok-text'"
                  title="Checkliste"
                ><EuGlyph name="list-checks" />{{ w.checklist.filter(x => x.d).length }}/{{ w.checklist.length }}</span>
                <span
                  v-if="sysOn('due') && w.dueOn"
                  class="inline-flex shrink-0 items-center gap-0.5 font-mono"
                  :class="isOverdue(w.dueOn, isOpen(w)) && 'font-semibold text-danger-text'"
                  :title="`fällig ${w.dueOn}`"
                ><EuGlyph name="calendar" />{{ fmtDueShort(w.dueOn) }}</span>
                <span
                  v-if="!w.checklist.length && !w.dueOn"
                  class="min-w-0 truncate"
                >{{ w.by ?? 'Gelöschtes Mitglied' }} · {{ ticketAge(w.createdAt) }}</span>
                <span class="flex-1" />
                <span
                  v-if="w.files.length"
                  class="inline-flex shrink-0 items-center gap-0.5 font-mono"
                  :title="`${w.files.length} Anhänge`"
                ><EuGlyph name="paperclip" />{{ w.files.length }}</span>
                <span
                  v-if="comments(w)"
                  class="inline-flex shrink-0 items-center gap-0.5 font-mono"
                  title="Kommentare"
                ><EuGlyph name="pencil" />{{ comments(w) }}</span>
                <span
                  v-if="sysOn('points') && w.points !== null"
                  class="shrink-0 rounded-full bg-surface-300 px-1.5 font-mono text-[11px] text-ink-soft"
                  title="Schätzung"
                >{{ w.points }}</span>
                <span
                  class="flex shrink-0 -space-x-1.5"
                  :title="w.assignees.length ? `Zuständig: ${w.assignees.map(a => a.name).join(', ')}` : 'Niemand zuständig'"
                  data-testid="wish-card-assignees"
                >
                  <span
                    v-for="a in w.assignees.slice(0, 3)"
                    :key="a.id"
                    class="grid size-6 place-items-center rounded-full bg-surface-300 text-[10px] font-semibold text-ink-soft ring-2 ring-surface-200"
                    :class="a.id === myId && 'bg-accent-soft text-accent-text'"
                  >{{ ticketInitials(a.name) }}</span>
                  <span
                    v-if="w.assignees.length > 3"
                    class="grid size-6 place-items-center rounded-full bg-surface-300 text-[10px] font-semibold text-ink-soft ring-2 ring-surface-200"
                  >+{{ w.assignees.length - 3 }}</span>
                  <span
                    v-if="!w.assignees.length"
                    class="grid size-6 place-items-center rounded-full bg-surface-300 text-[10px] font-semibold text-ink-soft"
                  >–</span>
                </span>
              </span>
            </button>
            <p
              v-if="!inCol(lane.items, st).filter(recent).length"
              class="m-0 px-1.5 py-3 text-center text-[12px] text-ink-dim"
            >
              {{ lane.label ? '–' : 'Hierher ziehen' }}
            </p>
            <button
              v-if="hidden(st) && lane === lanes[lanes.length - 1]"
              type="button"
              class="px-1.5 py-1 text-center text-[12px] text-ink-dim hover:text-ink"
              :data-testid="`ticket-col-more-${st.id}`"
              @click="expand(st)"
            >
              + {{ hidden(st) }} weitere
            </button>
          </div>
        </section>
      </template>
    </div>
    <p class="m-0 text-[12px] text-ink-dim">
      Ohne Maus: Ticket öffnen und den Stand dort wählen.
    </p>

    <Teleport to="body">
      <div
        v-if="move"
        class="fixed inset-0 z-[60] grid place-items-center bg-black/70 p-4"
      >
        <div
          class="flex w-[min(520px,100%)] flex-col gap-3.5 rounded-lg border border-line-control bg-surface-100 p-5"
          role="dialog"
          aria-modal="true"
          :aria-label="`${move.wish.key} verschieben`"
          data-testid="wish-move-dialog"
        >
          <EuLabel>{{ move.wish.key }} VERSCHIEBEN</EuLabel>
          <h2 class="m-0 font-display text-[20px] font-bold uppercase">
            {{ move.wish.title }}
          </h2>
          <p class="m-0 flex items-center gap-2 text-[14px]">
            <EuChip
              size="s"
              :variant="stageVariant(stageOfW(move.wish))"
            >
              {{ stageOfW(move.wish).name }}
            </EuChip> →
            <EuChip
              size="s"
              :variant="stageVariant(move.to)"
            >
              {{ move.to.name }}
            </EuChip>
          </p>
          <EuNotice
            v-if="moveOpenReq.length"
            variant="warn"
            data-testid="wish-move-required"
          >
            {{ moveOpenReq.length }} {{ moveOpenReq.length === 1 ? 'Pflichtpunkt' : 'Pflichtpunkte' }} der Checkliste offen: {{ moveOpenReq.map(x => x.t).join(' · ') }}. Verschieben geht trotzdem und steht im Verlauf.
          </EuNotice>
          <template v-if="move.wish.by">
            <EuField :label="moveNeedsComment ? `Nachricht an ${move.wish.by} (Pflicht${move.to.wait ? ': deine Rückfrage' : ''})` : `Nachricht an ${move.wish.by} (optional, kommt in dieselbe Benachrichtigung)`">
              <EuInput
                v-model="move.comment"
                as="textarea"
                rows="3"
                maxlength="5000"
                :placeholder="movePh(move.to)"
                data-testid="wish-move-comment"
              />
            </EuField>
            <label class="flex items-center gap-2 text-[14px]">
              <input
                v-model="move.notify"
                type="checkbox"
                :disabled="moveNeedsComment"
                data-testid="wish-move-notify"
              > {{ move.wish.by }} benachrichtigen
            </label>
            <p
              v-if="!moveSees"
              class="m-0 text-[12px] text-ink-dim"
            >
              {{ move.wish.by }} sieht weiter „{{ move.to.wait ? 'Wartet auf deine Antwort' : { new: 'Neu', planned: 'Eingeplant', progress: 'In Arbeit', done: 'Umgesetzt', declined: 'Abgelehnt' }[move.to.base] }}“; ohne Nachricht gibt es keine Benachrichtigung.
            </p>
          </template>
          <div class="flex justify-end gap-2">
            <EuButton @click="move = null">
              Abbrechen
            </EuButton>
            <EuButton
              variant="primary"
              :disabled="moving || !!moveCheck?.error"
              :title="moveCheck?.error ?? undefined"
              data-testid="wish-move-confirm"
              @click="doMove"
            >
              {{ moveOpenReq.length ? 'Trotzdem verschieben' : 'Verschieben' }}
            </EuButton>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>
