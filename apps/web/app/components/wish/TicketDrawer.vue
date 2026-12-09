<script setup lang="ts">
/*
 * Ticket im Entwicklerportal › 09 Tickets (Schublade rechts, zweispaltig wie Jira). Links: Titel, Beschreibung,
 * Checkliste mit Presets, Verknüpfungen, Pull Requests, Anhänge und Aktivität mit Kommentar; rechts: Stand und Details.
 * Alle Änderungen sammeln sich im Entwurf und gehen erst mit „Speichern“ raus, in einem Aufruf. Unten steht, was sich
 * ändert und ob die einreichende Person (genau eine) Nachricht bekommt.
 */
import { fmtBytes } from '@eudef/domain'
import { apiError, fmtWhen } from '~/utils/format'
import {
  checkMove, fieldsForKind, openRequiredFor, presetsFor, sameFieldValue, TICKET_LINK_LABEL, type TicketDraft, ticketDraftOf, ticketStage,
} from '~/utils/tickets'
import type { BoardData, BoardWish, WishPull } from '~/utils/wish-types'
import {
  WISH_FILES, WISH_KIND_LABEL, WISH_KIND_PREFIX, WISH_PRIORITY_LABEL, WISH_PULL_LABEL, wishKeyClass, wishPullVariant,
} from '~/utils/wishes'

const props = defineProps<{ wish: BoardWish, data: BoardData, myId: number | null }>()
const emit = defineEmits<{ close: [], saved: [], deleted: [], open: [key: string], config: [] }>()
const toast = useToast()
const cfg = computed(() => props.data.config)
const sysOn = (k: keyof BoardData['config']['sys']) => cfg.value.sys[k]?.on !== false

const d = ref<TicketDraft>(ticketDraftOf(cfg.value, props.wish))
// Anderes Ticket geöffnet: Entwurf neu; dasselbe Ticket frisch geladen (nach dem Speichern): siehe resync unten
watch(() => props.wish, (w, old) => {
  if (!old || old.id !== w.id) d.value = ticketDraftOf(cfg.value, w)
})

const nameOf = (id: number) => props.data.superusers.find(s => s.id === id)?.name ?? props.wish.assignees.find(a => a.id === id)?.name ?? '?'
const idList = (ids: number[]) => [...ids].sort((a, b) => a - b).join(',')
const pullNums = (p: WishPull[]) => p.map(x => x.number).sort((a, b) => a - b).join(',')
const linkSig = (l: { view: string, id: number }[]) => l.map(x => `${x.view}:${x.id}`).sort().join(',')
const stageById = (id: string) => cfg.value.stages.find(s => s.id === id) ?? ticketStage(cfg.value, props.wish)
const fromStage = computed(() => ticketStage(cfg.value, props.wish))
const toStage = computed(() => stageById(d.value.stage))
const kindFields = computed(() => fieldsForKind(cfg.value, d.value.kind))
const changedFields = computed(() => kindFields.value.filter(f => !sameFieldValue(d.value.fields[f.id], props.wish.fields[f.id])))
const addedLinks = computed(() => d.value.links.filter(l => !props.wish.links.some(o => o.id === l.id && o.view === l.view)))
const removedLinks = computed(() => props.wish.links.filter(o => !d.value.links.some(l => l.id === o.id && l.view === o.view)))
/** Regel „Duplikat“: dieses Ticket wird beim Speichern abgelehnt */
const dupRule = computed(() => {
  const l = addedLinks.value.find(x => x.view === 'duplicates')
  return l && cfg.value.rules.duplicate && props.wish.status !== 'done' && props.wish.status !== 'declined' && toStage.value.base !== 'declined' ? l : null
})

interface Change { text: string, sees: boolean }
const changes = computed<Change[]>(() => {
  const w = props.wish
  const x = d.value
  const c = cfg.value
  const out: Change[] = []
  const push = (text: string, sees = false) => out.push({ text, sees })
  if (x.kind !== w.kind) push(`Art ${WISH_KIND_LABEL[w.kind]} → ${WISH_KIND_LABEL[x.kind]}: neue Nummer ${WISH_KIND_PREFIX[x.kind]}-…, ${w.key} leitet weiter`, true)
  if (x.title.trim() && x.title.trim() !== w.title) push('Titel', true)
  if (toStage.value.id !== fromStage.value.id) {
    const t = moveCheck.value.transition
    push(`${t ? `${t.name}: ` : ''}Stand ${fromStage.value.name} → ${toStage.value.name}`, toStage.value.base !== w.status || asking.value)
  }
  if (x.priority !== w.priority) push(`Priorität → ${WISH_PRIORITY_LABEL[x.priority]}`)
  const was = w.assignees.map(a => a.id)
  const added = x.assigneeIds.filter(id => !was.includes(id))
  const removed = was.filter(id => !x.assigneeIds.includes(id))
  if (added.length || removed.length) push(`Zuständig: ${[...added.map(id => `+ ${nameOf(id)}`), ...removed.map(id => `− ${nameOf(id)}`)].join(', ')}${added.some(id => id !== props.myId) ? ' (bekommt Nachricht)' : ''}`)
  if (x.component !== w.component) push(`Komponente: ${c.components.find(k => k.id === x.component)?.name ?? 'keine'}`, c.sys.component.member !== 'none' && !!x.component)
  if ([...x.labels].sort().join() !== [...w.labels].sort().join()) push('Labels')
  for (const f of changedFields.value) push(f.name, f.member !== 'none' && f.type !== 'person')
  if (JSON.stringify(x.checklist) !== JSON.stringify(w.checklist)) push(`Checkliste ${x.checklist.filter(i => i.d).length}/${x.checklist.length}`)
  if (x.epicId !== w.epicId) push(`Epic: ${props.data.epics.find(e => e.id === x.epicId)?.title ?? 'keins'}`)
  if (x.releaseId !== w.releaseId) {
    const r = props.data.releases.find(e => e.id === x.releaseId)
    push(`Release: ${r?.name ?? 'Backlog'}`, c.sys.release.member !== 'none' && !!r && r.state !== 'live')
  }
  if (x.dueOn !== w.dueOn) push(`Fällig: ${x.dueOn ? `${x.dueOn.slice(8, 10)}.${x.dueOn.slice(5, 7)}.` : 'kein Datum'}`)
  if (x.points !== w.points) push(`Schätzung: ${x.points ?? '–'}`)
  if (idList(x.watcherIds) !== idList(w.watcherIds)) push('Beobachter')
  for (const l of addedLinks.value) push(`Verknüpfen: ${TICKET_LINK_LABEL[l.view]} ${l.key}`)
  for (const l of removedLinks.value) push(`Verknüpfung lösen: ${l.key}`)
  for (const p of x.pulls.filter(p => !w.pulls.some(q => q.number === p.number))) push(`PR #${p.number} verknüpfen`)
  for (const p of w.pulls.filter(p => !x.pulls.some(q => q.number === p.number))) push(`PR #${p.number} lösen`)
  if (x.autoDone !== w.autoDone) push(x.autoDone ? 'Automatisch umsetzen, sobald die PRs live sind' : 'Nicht automatisch umsetzen')
  const ok = x.files.filter(f => f.id)
  if (ok.length) {
    const intern = ok.filter(f => f.internal).length
    push(`${ok.length} ${ok.length === 1 ? 'Datei' : 'Dateien'} anhängen${intern ? ` (${intern} nur intern)` : ''}`, ok.length > intern)
  }
  if (x.comment.trim()) push(`${x.internal ? 'Interne Notiz' : `Antwort an ${w.by ?? 'die Person'}`}: „${x.comment.trim().slice(0, 60)}${x.comment.trim().length > 60 ? ' …' : ''}“`, !x.internal)
  return out
})
/** Hinweise auf Regeln, die beim Speichern greifen */
const ruleNotes = computed(() => {
  const out: string[] = []
  const w = props.wish
  if (dupRule.value) out.push(`Regel Duplikat: Stand → Abgelehnt mit Hinweis auf ${dupRule.value.key}`)
  if (toStage.value.base === 'progress' && !toStage.value.wait && (w.status === 'new' || w.status === 'planned') && sysOn('subtasks')) {
    for (const p of presetsFor(cfg.value, d.value.kind, d.value.component).filter(p => p.auto === 'progress')) out.push(`Preset „${p.name}“ kommt automatisch dazu`)
  }
  return out
})
const dirty = computed(() => changes.value.length > 0)
const sees = computed(() => changes.value.filter(c => c.sees))
const notifies = computed(() => !!props.wish.by && !(props.wish.memberId === props.myId) && (sees.value.length > 0 || !!dupRule.value))
const uploading = computed(() => d.value.files.some(f => !f.id && !f.error))
/** Offene Pflichtpunkte beim Wechsel nach „Im Test“/„Umgesetzt“: fragen nur nach */
const openReq = computed(() => (toStage.value.id !== fromStage.value.id ? openRequiredFor(d.value.checklist, toStage.value) : []))
/** Workflow: streng nur Übergänge, Pflichtnachricht (Rückfrage) – wie der Server prüft */
const moveCheck = computed(() => checkMove(cfg.value, d.value.kind, fromStage.value.id, toStage.value.id, {
  transitionId: d.value.transition,
  publicComment: !!d.value.comment.trim() && !d.value.internal,
  hasMember: !!props.wish.by && !(props.wish.memberId === props.myId),
}))
/** Mit diesem Speichern geht eine Rückfrage an die Person */
const asking = computed(() => toStage.value.wait && !fromStage.value.wait && !!props.wish.by && !(props.wish.memberId === props.myId))
const blockedBy = computed(() => d.value.links.filter(l => l.view === 'blockedBy' && l.status !== 'done' && l.status !== 'declined'))
const epic = computed(() => (sysOn('epic') ? props.data.epics.find(e => e.id === d.value.epicId) ?? null : null))

/* PR verknüpfen: Suche über den GitHub-Zwischenspeicher */
const prq = ref('')
const prHits = ref<WishPull[]>([])
const prError = ref('')
let prTimer: ReturnType<typeof setTimeout> | undefined
watch(prq, (q) => {
  clearTimeout(prTimer)
  prError.value = ''
  if (!q.trim()) {
    prHits.value = []
    return
  }
  prTimer = setTimeout(async () => {
    try {
      const r = await $fetch<{ pulls: WishPull[] }>('/api/admin/wishes/pulls', { query: { q } })
      prHits.value = r.pulls.filter(p => !d.value.pulls.some(x => x.number === p.number))
    }
    catch (e) {
      prError.value = apiError(e).message
    }
  }, 250)
})
function addPull(p: WishPull) {
  d.value.pulls = [...d.value.pulls, p]
  prq.value = ''
}
function addPullByNumber() {
  const n = Number(prq.value.trim().replace(/^#/, ''))
  if (!Number.isInteger(n) || n <= 0 || d.value.pulls.some(p => p.number === n)) return
  addPull(prHits.value.find(p => p.number === n) ?? { number: n, title: '', url: '', state: 'unknown' })
}

/** Nur Geändertes schicken */
function bodyOf(): Record<string, unknown> {
  const w = props.wish
  const x = d.value
  const b: Record<string, unknown> = {}
  if (x.kind !== w.kind) b.kind = x.kind
  if (x.title.trim() && x.title.trim() !== w.title) b.title = x.title.trim()
  if (toStage.value.id !== fromStage.value.id) b.stage = toStage.value.id
  if (b.stage && x.transition) b.transition = x.transition
  if (x.priority !== w.priority) b.priority = x.priority
  if (idList(x.assigneeIds) !== idList(w.assignees.map(a => a.id))) b.assigneeIds = x.assigneeIds
  if (x.component !== w.component) b.component = x.component
  if ([...x.labels].sort().join() !== [...w.labels].sort().join()) b.labels = x.labels
  if (changedFields.value.length) b.fields = Object.fromEntries(changedFields.value.map(f => [f.id, x.fields[f.id] ?? null]))
  if (JSON.stringify(x.checklist) !== JSON.stringify(w.checklist)) b.checklist = x.checklist
  if (x.epicId !== w.epicId) b.epicId = x.epicId
  if (x.releaseId !== w.releaseId) b.releaseId = x.releaseId
  if (x.dueOn !== w.dueOn) b.dueOn = x.dueOn
  if (x.points !== w.points) b.points = x.points
  if (idList(x.watcherIds) !== idList(w.watcherIds)) b.watcherIds = x.watcherIds
  if (linkSig(x.links) !== linkSig(w.links)) b.links = x.links.map(l => ({ view: l.view, id: l.id }))
  if (pullNums(x.pulls) !== pullNums(w.pulls)) b.pulls = x.pulls.map(p => p.number)
  if (x.autoDone !== w.autoDone) b.autoDone = x.autoDone
  if (x.comment.trim()) {
    b.comment = x.comment.trim()
    b.internal = x.internal
  }
  const files = x.files.filter(f => f.id).map(f => ({ id: f.id!, internal: f.internal }))
  if (files.length) b.files = files
  return b
}

let resync = false
const busy = ref(false)
async function save() {
  const w = props.wish
  busy.value = true
  try {
    const r = await $fetch<{ notified: boolean, key: string, prComments: { posted: number[], skipped: number[], failed: number[] } | null }>(`/api/admin/wishes/${w.id}`, { method: 'PATCH', body: bodyOf() })
    const pc = r.prComments
    const prNote = pc?.posted.length ? ` · Kommentar in ${pc.posted.map(n => `#${n}`).join(', ')}` : ''
    toast.add({ title: `${r.key} gespeichert · ${r.notified ? `1 Benachrichtigung an ${w.by ?? 'die Person'}` : `keine Benachrichtigung an ${w.by ?? 'die Person'}`}${prNote}`, color: 'success' })
    if (pc?.failed.length) toast.add({ title: `Kommentar in ${pc.failed.map(n => `PR #${n}`).join(', ')} nicht möglich: GitHub-Token mit Schreibrecht fehlt oder GitHub nicht erreichbar.`, color: 'warning' })
    resync = true
    emit('saved')
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = false
  }
}
/* Nach dem Speichern kommen die neuen Werte vom Board: Entwurf darauf setzen (Kommentar und Dateien sind dann drin) */
watch(() => props.wish, (w) => {
  if (!resync) return
  resync = false
  d.value = ticketDraftOf(cfg.value, w)
})

async function markRead() {
  busy.value = true
  try {
    await $fetch(`/api/admin/wishes/${props.wish.id}`, { method: 'PATCH', body: {} })
    emit('saved')
  }
  finally {
    busy.value = false
  }
}

const confirmFile = ref<number | null>(null)
async function removeFile(id: number) {
  try {
    await $fetch(`/api/admin/wishes/${props.wish.id}/files/${id}`, { method: 'DELETE' })
    confirmFile.value = null
    emit('saved')
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
}

const confirmDelete = ref(false)
async function remove() {
  busy.value = true
  try {
    await $fetch(`/api/admin/wishes/${props.wish.id}`, { method: 'DELETE' })
    toast.add({ title: `${props.wish.key} gelöscht.`, color: 'success' })
    emit('deleted')
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = false
  }
}

const watching = computed(() => props.myId !== null && d.value.watcherIds.includes(props.myId))
function toggleWatch() {
  if (props.myId === null) return
  d.value.watcherIds = watching.value ? d.value.watcherIds.filter(x => x !== props.myId) : [...d.value.watcherIds, props.myId]
}
async function copyLink() {
  const url = `${location.origin}/entwickler/tickets?t=${props.wish.key}`
  try {
    await navigator.clipboard.writeText(url)
    toast.add({ title: `Link kopiert: ${url}`, color: 'success' })
  }
  catch {
    toast.add({ title: url, color: 'neutral' })
  }
}

/* Schließen oder ein anderes Ticket öffnen mit ungespeicherten Änderungen fragt einmal nach */
const askLeave = ref<null | { open?: string, config?: boolean }>(null)
function leave(to: { open?: string, config?: boolean }) {
  if (to.open) emit('open', to.open)
  else if (to.config) emit('config')
  else emit('close')
}
function tryLeave(to: { open?: string, config?: boolean } = {}) {
  if (dirty.value && !askLeave.value) {
    askLeave.value = to
    return
  }
  askLeave.value = null
  leave(to)
}
const tryClose = () => tryLeave()
defineExpose({ tryClose })
const fileUrl = (id: number) => `/api/wishes/files/${id}`
</script>

<template>
  <aside
    class="fixed inset-y-0 right-0 z-50 flex w-[min(1040px,100%)] flex-col border-l border-line bg-surface-100"
    :aria-label="`Ticket ${wish.key}`"
    data-testid="wish-drawer"
  >
    <div class="flex flex-wrap items-center gap-2 border-b border-line px-5 py-3">
      <span class="flex min-w-0 items-center gap-1.5 text-[13px] text-ink-muted">
        <template v-if="epic">
          <span
            class="truncate font-semibold"
            :style="{ color: epic.color }"
          >{{ epic.title }}</span><span>/</span>
        </template>
        <span
          class="font-mono text-[14px] font-medium tracking-[0.04em]"
          :class="wishKeyClass(wish.kind)"
          data-testid="wish-drawer-key"
        >{{ wish.key }}</span>
        <span
          v-if="wish.formerKey"
          class="text-[12px] text-ink-dim"
        >früher {{ wish.formerKey }}</span>
      </span>
      <span class="flex-1" />
      <EuButton
        v-if="sysOn('watchers') && myId !== null"
        size="s"
        :aria-pressed="watching"
        title="Bei Änderungen eine Glocke bekommen (mit Speichern)"
        data-testid="ticket-watch"
        @click="toggleWatch"
      >
        <EuGlyph :name="watching ? 'eye' : 'eye-off'" /> Beobachten <span class="font-mono text-ink-dim">{{ d.watcherIds.length }}</span>
      </EuButton>
      <EuButton
        size="s"
        title="Link kopieren"
        @click="copyLink"
      >
        <EuGlyph name="copy" /> Link
      </EuButton>
      <EuButton
        size="s"
        aria-label="Ticket schließen"
        @click="tryClose"
      >
        Schließen <EuGlyph name="x" />
      </EuButton>
    </div>

    <EuNotice
      v-if="askLeave"
      variant="warn"
      class="mx-5 mt-3"
    >
      <div class="flex flex-wrap items-center gap-2">
        <span class="flex-1">Ungespeicherte Änderungen verwerfen?</span>
        <EuButton
          size="s"
          @click="askLeave = null"
        >
          Weiter bearbeiten
        </EuButton>
        <EuButton
          size="s"
          variant="danger"
          data-testid="ticket-discard-leave"
          @click="tryLeave(askLeave)"
        >
          Verwerfen
        </EuButton>
      </div>
    </EuNotice>

    <div class="min-h-0 flex-1 overflow-y-auto">
      <div class="grid grid-cols-1 gap-5 px-5 py-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div class="flex min-w-0 flex-col gap-5">
          <div>
            <input
              v-model="d.title"
              class="m-0 box-border w-full rounded-sm border border-transparent bg-transparent px-1 py-0.5 font-display text-[24px] leading-tight font-bold text-ink uppercase hover:border-line-control focus:border-accent focus:outline-none"
              maxlength="140"
              aria-label="Titel"
              data-testid="ticket-title"
              @keydown.enter.prevent="($event.target as HTMLInputElement).blur()"
            >
            <p class="m-0 mt-1 px-1 font-mono text-[12px] text-ink-dim">
              {{ WISH_KIND_LABEL[wish.kind] }} · eingereicht von {{ wish.by ?? 'Gelöschtes Mitglied' }} · {{ fmtWhen(wish.createdAt) }}
            </p>
          </div>

          <EuNotice
            v-if="blockedBy.length"
            variant="warn"
            data-testid="ticket-blocked"
          >
            Wird blockiert von
            <template
              v-for="(l, i) in blockedBy"
              :key="l.id"
            >
              <button
                type="button"
                class="font-mono underline"
                @click="tryLeave({ open: l.key })"
              >
                {{ l.key }}
              </button>{{ i < blockedBy.length - 1 ? ', ' : '' }}
            </template>: erst danach sinnvoll.
          </EuNotice>

          <section
            class="overflow-hidden rounded-md border border-line bg-surface-200"
            data-testid="wish-description"
          >
            <div class="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2.5">
              <EuLabel>BESCHREIBUNG</EuLabel>
              <span class="font-mono text-[11px] text-ink-dim">{{ wish.by ?? 'Gelöschtes Mitglied' }} · {{ fmtWhen(wish.createdAt) }}</span>
            </div>
            <p class="m-0 px-4 py-3.5 text-[15px] leading-relaxed break-words whitespace-pre-line text-ink">
              {{ wish.body }}
            </p>
            <dl
              v-if="wish.page || wish.client"
              class="m-0 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 border-t border-line bg-surface-100/60 px-4 py-2.5 text-[12px]"
            >
              <template v-if="wish.page">
                <dt class="text-ink-muted">
                  Seite
                </dt>
                <dd class="m-0 min-w-0 truncate">
                  <NuxtLink
                    :to="wish.page"
                    class="font-mono text-accent-text"
                  >
                    {{ wish.page }}
                  </NuxtLink>
                </dd>
              </template>
              <template v-if="wish.client">
                <dt class="text-ink-muted">
                  Umgebung
                </dt>
                <dd
                  class="m-0 min-w-0 text-ink-soft"
                  :title="wish.client.ua"
                  data-testid="wish-client"
                >
                  {{ wish.client.summary }}<span
                    v-if="wish.client.lang || wish.client.dark !== null"
                    class="text-ink-dim"
                  > · {{ [wish.client.lang, wish.client.dark === null ? '' : wish.client.dark ? 'dunkel' : 'hell'].filter(Boolean).join(' · ') }}</span>
                </dd>
              </template>
            </dl>
          </section>
          <div
            v-if="wish.memberReplied"
            class="flex flex-wrap items-center gap-2 rounded-sm border border-accent bg-accent-soft px-3 py-2 text-[13px]"
          >
            <span class="flex-1">{{ wish.by ?? 'Die Person' }} hat nachgefragt (siehe Aktivität).</span>
            <EuButton
              size="s"
              :disabled="busy"
              data-testid="wish-mark-read"
              @click="markRead"
            >
              Als gelesen markieren
            </EuButton>
          </div>

          <TicketDrawerChecklist
            v-if="sysOn('subtasks')"
            v-model:draft="d"
            :data="data"
          />
          <TicketDrawerLinks
            v-if="sysOn('links')"
            v-model:draft="d"
            :data="data"
            :wish="wish"
            @open="key => tryLeave({ open: key })"
          />

          <section class="flex flex-col gap-2">
            <EuLabel>PULL REQUESTS</EuLabel>
            <ul
              v-if="d.pulls.length"
              class="m-0 flex list-none flex-col gap-1.5 p-0"
            >
              <li
                v-for="p in d.pulls"
                :key="p.number"
                class="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2.5 rounded-sm border border-line bg-bg px-2.5 py-2 text-[13px]"
                data-testid="wish-pull"
              >
                <a
                  v-if="p.url"
                  :href="p.url"
                  target="_blank"
                  rel="noopener"
                  class="font-mono text-accent-text"
                >#{{ p.number }}</a>
                <span
                  v-else
                  class="font-mono text-accent-text"
                >#{{ p.number }}</span>
                <span class="truncate">{{ p.title || 'Titel unbekannt' }}</span>
                <span class="flex items-center gap-1.5">
                  <EuChip
                    size="s"
                    :variant="wishPullVariant(p.state)"
                  >{{ WISH_PULL_LABEL[p.state] }}</EuChip>
                  <EuButton
                    size="s"
                    variant="ghost"
                    :aria-label="`PR #${p.number} lösen`"
                    @click="d.pulls = d.pulls.filter(x => x.number !== p.number)"
                  ><EuGlyph name="x" /></EuButton>
                </span>
              </li>
            </ul>
            <EuInput
              v-model="prq"
              size="s"
              type="search"
              placeholder="PR verknüpfen: Nummer oder Titel"
              aria-label="PR suchen"
              data-testid="wish-pull-search"
              @keydown.enter.prevent="addPullByNumber"
            />
            <p
              v-if="prError"
              class="m-0 text-[12px] text-danger-text"
            >
              {{ prError }} Mit Enter lässt sich eine PR-Nummer trotzdem verknüpfen.
            </p>
            <ul
              v-if="prHits.length"
              class="m-0 flex list-none flex-col rounded-sm border border-line-control bg-surface-200 p-0"
            >
              <li
                v-for="p in prHits"
                :key="p.number"
                class="border-t border-line first:border-t-0"
              >
                <button
                  type="button"
                  class="flex w-full items-center gap-2 px-2.5 py-2 text-left text-[13px] hover:bg-surface-300"
                  data-testid="wish-pull-hit"
                  @click="addPull(p)"
                >
                  <span class="font-mono text-accent-text">#{{ p.number }}</span>
                  <span class="flex-1 truncate">{{ p.title }}</span>
                  <EuChip
                    size="s"
                    :variant="wishPullVariant(p.state)"
                  >
                    {{ WISH_PULL_LABEL[p.state] }}
                  </EuChip>
                </button>
              </li>
            </ul>
            <label
              v-if="d.pulls.length"
              class="flex items-start gap-2 text-[13px] text-ink-soft"
            >
              <input
                v-model="d.autoDone"
                type="checkbox"
                class="mt-0.5"
                data-testid="wish-auto-done"
              >
              <span>Sobald alle PRs live sind: automatisch auf <b>Umgesetzt</b> setzen und {{ wish.by ?? 'die Person' }} einmal benachrichtigen</span>
            </label>
          </section>

          <section class="flex flex-col gap-2">
            <EuLabel>ANHÄNGE</EuLabel>
            <ul
              v-if="wish.files.length"
              class="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(132px,1fr))] gap-2 p-0"
            >
              <li
                v-for="f in wish.files"
                :key="f.id"
                class="flex flex-col gap-1 rounded-sm border border-line bg-bg p-1.5 text-[12px]"
                data-testid="wish-file"
              >
                <a
                  :href="fileUrl(f.id)"
                  target="_blank"
                  rel="noopener"
                  class="flex flex-col gap-1 text-ink-soft no-underline"
                >
                  <img
                    v-if="f.mime.startsWith('image/')"
                    :src="fileUrl(f.id)"
                    alt=""
                    loading="lazy"
                    class="h-16 w-full rounded-xs object-cover"
                  >
                  <span
                    v-else
                    class="grid h-16 place-items-center rounded-xs bg-surface-300 font-mono text-[10px] tracking-[0.08em] text-ink-dim"
                  >{{ (f.name.split('.').pop() || '').toUpperCase().slice(0, 4) }}</span>
                  <span class="truncate">{{ f.name }}</span>
                </a>
                <span class="text-ink-dim">{{ f.by ?? '–' }} · {{ fmtBytes(f.bytes) }}</span>
                <EuChip
                  v-if="f.internal"
                  size="s"
                  variant="gold"
                  class="self-start"
                >
                  INTERN
                </EuChip>
                <EuButton
                  v-if="confirmFile !== f.id"
                  size="s"
                  variant="ghost"
                  class="min-h-7 text-[11px]"
                  :aria-label="`${f.name} löschen`"
                  @click="confirmFile = f.id"
                >
                  Löschen
                </EuButton>
                <EuButton
                  v-else
                  size="s"
                  variant="danger"
                  class="min-h-7 text-[11px]"
                  @click="removeFile(f.id)"
                >
                  Wirklich löschen
                </EuButton>
              </li>
            </ul>
            <WishFilePicker
              v-model="d.files"
              :max="Math.max(0, WISH_FILES.maxPerTicket - wish.files.length)"
              with-internal
            />
          </section>

          <TicketDrawerActivity
            v-model:draft="d"
            :data="data"
            :wish="wish"
            :my-id="myId"
            @changed="emit('saved')"
          />
        </div>

        <TicketDrawerDetails
          v-model:draft="d"
          :data="data"
          :wish="wish"
          :my-id="myId"
          class="lg:sticky lg:top-0 lg:self-start"
          @config="tryLeave({ config: true })"
        />
      </div>
    </div>

    <div class="border-t border-line bg-surface-100 px-5 py-3">
      <EuNotice
        v-if="moveCheck.error"
        variant="warn"
        class="mb-2"
        data-testid="ticket-move-error"
      >
        {{ moveCheck.error }}{{ moveCheck.needsComment ? ` Schreib sie unter Aktivität (nicht als interne Notiz).` : '' }}
      </EuNotice>
      <EuNotice
        v-if="openReq.length"
        variant="warn"
        class="mb-2"
        data-testid="ticket-open-required"
      >
        {{ openReq.length }} {{ openReq.length === 1 ? 'Pflichtpunkt' : 'Pflichtpunkte' }} offen für „{{ toStage.name }}“: {{ openReq.map(x => x.t).join(' · ') }}. Speichern geht trotzdem und steht im Verlauf.
      </EuNotice>
      <div
        v-if="dirty"
        class="mb-2 flex max-h-32 flex-col gap-0.5 overflow-y-auto rounded-sm border border-accent bg-accent-soft px-3 py-2 text-[13px]"
        data-testid="wish-changes"
      >
        <span><b>{{ changes.length }} {{ changes.length === 1 ? 'Änderung' : 'Änderungen' }}:</b> {{ changes.map(c => c.text).join(' · ') }}</span>
        <span
          v-for="n in ruleNotes"
          :key="n"
          class="text-ink-muted"
        >{{ n }}</span>
        <span
          class="text-accent-text"
          data-testid="wish-notify-line"
        ><EuGlyph name="arrow-right" /> {{ notifies ? `genau 1 Benachrichtigung an ${wish.by}${asking ? ' („Rückfrage an dich“)' : ''}${sees.length ? ` (${sees.map(c => c.text.split(':')[0]).join(', ')})` : ''}` : `keine Benachrichtigung an ${wish.by ?? 'die einreichende Person'}` }}</span>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <EuButton
          v-if="!confirmDelete"
          size="s"
          variant="danger"
          @click="confirmDelete = true"
        >
          Ticket löschen
        </EuButton>
        <template v-else>
          <EuButton
            size="s"
            variant="ghost"
            @click="confirmDelete = false"
          >
            Abbrechen
          </EuButton>
          <EuButton
            size="s"
            variant="danger"
            :disabled="busy"
            data-testid="wish-delete-confirm"
            @click="remove"
          >
            Wirklich löschen
          </EuButton>
        </template>
        <span
          v-if="!dirty"
          class="text-[12px] text-ink-dim"
        >Nichts geändert.</span>
        <span class="flex-1" />
        <EuButton
          :disabled="!dirty || busy"
          @click="d = ticketDraftOf(cfg, wish)"
        >
          Verwerfen
        </EuButton>
        <EuButton
          variant="primary"
          :disabled="!dirty || busy || uploading || !!moveCheck.error"
          data-testid="wish-save"
          @click="save"
        >
          {{ uploading ? 'Lädt hoch …' : 'Speichern' }}
        </EuButton>
      </div>
    </div>
  </aside>
</template>
