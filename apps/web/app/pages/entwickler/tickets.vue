<script setup lang="ts">
/*
 * Entwicklerportal › 09 Tickets (nur Superuser; früher Adminpanel › Wünsche): Tickets aus „Feedback & Wünsche“,
 * Fehlerprotokoll und Beta-Rückmeldungen in Spalten je Stand. Karten lassen sich ziehen;
 * dann fragt ein Dialog nach einer optionalen Nachricht und ob die Person benachrichtigt wird (eine Nachricht).
 * Ein Klick öffnet das Ticket als Schublade; dort ändert sich nichts, bevor „Speichern“ gedrückt ist.
 * Umgesetzt und Abgelehnt zeigen nur die letzten 30 Tage, ältere über „Archiv“. „Neues Ticket“ legt direkt hier an.
 */
import type { BoardData, BoardWish } from '~/utils/wish-types'
import { apiError } from '~/utils/format'
import {
  WISH_KIND_OPTIONS, WISH_KIND_PREFIX, WISH_PRIORITY_LABEL, WISH_PULL_LABEL, WISH_STATUS_LABEL, WISH_STATUSES, type WishKind, type WishStatus,
  wishKeyClass, wishPriorityClass, wishPullVariant, wishStatusVariant,
} from '~/utils/wishes'

definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Tickets · Entwicklerportal · EUDEF', robots: 'noindex' })

const ARCHIVE_DAYS = 30
const toast = useToast()
const route = useRoute()
const router = useRouter()
const { me } = useAuth()
const myId = computed(() => (me.value && 'member' in me.value && me.value.member ? me.value.member.id : null))
const navCount = useState('portal-wish-count', () => 0)
const { data, refresh, error } = await useFetch<BoardData>('/api/admin/wishes')
watch(() => data.value?.counts.new, n => n !== undefined && (navCount.value = n), { immediate: true })

/* Filter */
const kind = ref<WishKind | ''>('')
const mine = ref(false)
const archive = ref(false)
const search = ref('')
const initials = (name: string) => name.replace(/[^\p{L}\d]/gu, '').slice(0, 2).toUpperCase()
const isOpen = (w: BoardWish) => w.status !== 'done' && w.status !== 'declined'
const kinds = computed(() => [
  { key: '' as const, label: 'Alle', prefix: '', n: (data.value?.wishes ?? []).filter(isOpen).length },
  ...WISH_KIND_OPTIONS.map(k => ({ key: k.key, label: k.label, prefix: WISH_KIND_PREFIX[k.key], n: (data.value?.wishes ?? []).filter(w => w.kind === k.key && isOpen(w)).length })),
])
const recent = (w: BoardWish) => isOpen(w) || archive.value || Date.now() - new Date(w.statusChangedAt ?? w.createdAt).getTime() < ARCHIVE_DAYS * 86400_000
const visible = computed(() => {
  const q = search.value.trim().toLowerCase()
  return (data.value?.wishes ?? []).filter((w) => {
    if (kind.value && w.kind !== kind.value) return false
    if (mine.value && !w.assignees.some(a => a.id === myId.value)) return false
    if (!q) return true
    const hay = [w.key, w.formerKey ?? '', w.title, w.body, w.by ?? '', ...w.assignees.map(a => a.name), ...w.pulls.map(p => `#${p.number}`)].join('\n').toLowerCase()
    return q.split(/\s+/).every(t => hay.includes(t))
  })
})
const columns = computed(() => WISH_STATUSES.map((st) => {
  const all = visible.value.filter(w => w.status === st)
  const items = all.filter(recent)
  return { st, items, hidden: all.length - items.length, closed: st === 'done' || st === 'declined' }
}))

/* Ticket öffnen (auch per ?t=BUG-7 aus Benachrichtigungen) */
const selId = ref<number | null>(null)
const sel = computed(() => data.value?.wishes.find(w => w.id === selId.value) ?? null)
function open(w: BoardWish) {
  selId.value = w.id
  router.replace({ query: { ...route.query, t: w.key } })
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
/* Neues Ticket direkt im Board */
const creating = ref(false)
const createDialog = ref<{ tryClose: () => void } | null>(null)
async function onCreated(key: string) {
  creating.value = false
  await refresh()
  const w = data.value?.wishes.find(x => x.key === key)
  if (w) open(w)
}

function onKey(e: KeyboardEvent) {
  if (e.key !== 'Escape') return
  if (creating.value) createDialog.value?.tryClose()
  else if (move.value) move.value = null
  else if (selId.value) drawer.value?.tryClose()
}
onMounted(() => document.addEventListener('keydown', onKey))
onBeforeUnmount(() => document.removeEventListener('keydown', onKey))

/* Ziehen und Ablegen: öffnet den Dialog „Verschieben“ */
const dragId = ref<number | null>(null)
const overCol = ref<WishStatus | null>(null)
function onDragStart(e: DragEvent, w: BoardWish) {
  dragId.value = w.id
  e.dataTransfer?.setData('text/plain', w.key)
  if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move'
}
function onDrop(st: WishStatus) {
  overCol.value = null
  const w = data.value?.wishes.find(x => x.id === dragId.value)
  dragId.value = null
  if (w && w.status !== st) move.value = { wish: w, to: st, comment: '', notify: !!w.by }
}
const move = ref<{ wish: BoardWish, to: WishStatus, comment: string, notify: boolean } | null>(null)
const moving = ref(false)
async function doMove() {
  const m = move.value
  if (!m) return
  moving.value = true
  try {
    const r = await $fetch<{ notified: boolean }>(`/api/admin/wishes/${m.wish.id}`, { method: 'PATCH', body: { status: m.to, comment: m.comment.trim() || undefined, notify: m.notify } })
    toast.add({ title: `${m.wish.key} → ${WISH_STATUS_LABEL[m.to]}${r.notified ? ` · 1 Benachrichtigung an ${m.wish.by}` : ' · ohne Benachrichtigung'}`, color: 'success' })
    move.value = null
    await refresh()
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    moving.value = false
  }
}
const movePh = (st: WishStatus) => (st === 'declined' ? 'z. B. warum nicht' : st === 'done' ? 'z. B. Ist seit heute live.' : 'z. B. Kommt mit dem nächsten Update.')
const age = (iso: string) => {
  const h = (Date.now() - new Date(iso).getTime()) / 3600_000
  return h < 1 ? 'gerade' : h < 24 ? `${Math.floor(h)} h` : `${Math.floor(h / 24)} T`
}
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
      v-else-if="data"
      class="flex flex-col gap-4"
      data-testid="admin-wishes"
    >
      <div class="flex flex-wrap items-center gap-2.5">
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
          :aria-pressed="mine"
          @click="mine = !mine"
        >
          Nur mir zugewiesen
        </EuButton>
        <EuButton
          size="s"
          :aria-pressed="archive"
          data-testid="wish-archive"
          @click="archive = !archive"
        >
          Archiv
        </EuButton>
        <EuInput
          v-model="search"
          size="s"
          type="search"
          placeholder="Suchen: Titel, Name, BUG-7, #134 …"
          class="ml-auto w-[min(320px,100%)]"
          aria-label="Suchen"
        />
        <EuButton
          size="s"
          variant="primary"
          data-testid="wish-create"
          @click="creating = true"
        >
          + Neues Ticket
        </EuButton>
      </div>

      <p
        v-if="!data.wishes.length"
        class="m-0 rounded-md border border-dashed border-line-strong p-5 text-[14px] text-ink-muted"
      >
        Noch keine Tickets. Mitglieder reichen über den Knopf „Feedback“ im Seitenkopf ein, Superuser legen mit „Neues Ticket“ direkt an.
      </p>

      <div
        class="grid grid-cols-[repeat(5,minmax(230px,1fr))] items-start gap-3 overflow-x-auto pb-1.5"
        data-testid="wish-board"
      >
        <section
          v-for="c in columns"
          :key="c.st"
          class="flex min-h-[420px] flex-col rounded-md border"
          :class="overCol === c.st ? 'border-accent bg-accent-soft' : 'border-line bg-surface-100'"
          :aria-label="WISH_STATUS_LABEL[c.st]"
          :data-testid="`wish-col-${c.st}`"
          @dragover.prevent="overCol = c.st"
          @dragleave="overCol === c.st && (overCol = null)"
          @drop.prevent="onDrop(c.st)"
        >
          <div class="flex items-center gap-2 border-b border-line px-3 py-2.5">
            <EuChip
              size="s"
              :variant="wishStatusVariant(c.st)"
            >
              {{ WISH_STATUS_LABEL[c.st] }}
            </EuChip>
            <span class="font-mono text-[12px] text-ink-dim">{{ c.items.length }}</span>
            <span
              v-if="c.closed && !archive"
              class="ml-auto text-[11px] text-ink-dim"
            >letzte {{ ARCHIVE_DAYS }} Tage</span>
          </div>
          <div class="flex flex-col gap-2 p-2.5">
            <button
              v-for="w in c.items"
              :key="w.id"
              type="button"
              draggable="true"
              class="flex w-full cursor-grab flex-col gap-2 rounded-sm border bg-surface-200 px-3 py-2.5 text-left hover:border-line-control"
              :class="[selId === w.id ? 'border-accent ring-1 ring-accent' : 'border-line', w.status === 'new' || w.memberReplied ? 'border-l-[3px] border-l-accent' : '', dragId === w.id ? 'opacity-50' : '']"
              :data-testid="`wish-card`"
              :data-key="w.key"
              @dragstart="onDragStart($event, w)"
              @dragend="dragId = null; overCol = null"
              @click="open(w)"
            >
              <span class="flex items-center gap-2">
                <span
                  class="font-mono text-[12px] font-medium tracking-[0.04em]"
                  :class="wishKeyClass(w.kind)"
                >{{ w.key }}</span>
                <EuChip
                  v-if="w.memberReplied"
                  size="s"
                  variant="ok"
                >
                  NACHFRAGE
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
                <span class="min-w-0 truncate">{{ w.by ?? 'Gelöschtes Mitglied' }}</span>
                <span class="shrink-0 whitespace-nowrap">· {{ age(w.createdAt) }}</span>
                <span class="flex-1" />
                <span
                  v-if="w.files.length"
                  class="inline-flex shrink-0 items-center gap-0.5 font-mono"
                  :title="`${w.files.length} Anhänge`"
                ><svg
                  width="12"
                  height="12"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                  aria-hidden="true"
                ><path d="m21.4 11.1-9.2 9.2a6 6 0 0 1-8.5-8.5l9.2-9.2a4 4 0 0 1 5.7 5.7l-9.2 9.2a2 2 0 0 1-2.8-2.8l8.5-8.5" /></svg>{{ w.files.length }}</span>
                <span
                  v-if="w.entries.some(e => e.type === 'comment')"
                  class="shrink-0 font-mono whitespace-nowrap"
                  title="Kommentare"
                ><EuGlyph name="pencil" /> {{ w.entries.filter(e => e.type === 'comment').length }}</span>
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
                  >{{ initials(a.name) }}</span>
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
              v-if="!c.items.length"
              class="m-0 px-1.5 py-4 text-center text-[12px] text-ink-dim"
            >
              Hierher ziehen
            </p>
            <button
              v-if="c.hidden"
              type="button"
              class="px-1.5 py-1 text-center text-[12px] text-ink-dim hover:text-ink"
              @click="archive = true"
            >
              + {{ c.hidden }} ältere im Archiv
            </button>
          </div>
        </section>
      </div>
      <p class="m-0 text-[12px] text-ink-dim">
        Karten in eine andere Spalte ziehen ändert den Stand; ohne Maus: Ticket öffnen und den Stand dort wählen.
      </p>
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
          :superusers="data.superusers"
          :my-id="myId"
          @close="close"
          @saved="refresh()"
          @deleted="close(); refresh()"
        />
      </template>

      <WishCreateDialog
        v-if="creating && data"
        ref="createDialog"
        :superusers="data.superusers"
        :my-id="myId"
        @close="creating = false"
        @created="onCreated"
      />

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
              :variant="wishStatusVariant(move.wish.status)"
            >
              {{ WISH_STATUS_LABEL[move.wish.status] }}
            </EuChip> →
            <EuChip
              size="s"
              :variant="wishStatusVariant(move.to)"
            >
              {{ WISH_STATUS_LABEL[move.to] }}
            </EuChip>
          </p>
          <template v-if="move.wish.by">
            <EuField :label="`Nachricht an ${move.wish.by} (optional, kommt in dieselbe Benachrichtigung)`">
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
                data-testid="wish-move-notify"
              > {{ move.wish.by }} benachrichtigen
            </label>
          </template>
          <div class="flex justify-end gap-2">
            <EuButton @click="move = null">
              Abbrechen
            </EuButton>
            <EuButton
              variant="primary"
              :disabled="moving"
              data-testid="wish-move-confirm"
              @click="doMove"
            >
              Verschieben
            </EuButton>
          </div>
        </div>
      </div>
    </Teleport>
  </PortalPage>
</template>
