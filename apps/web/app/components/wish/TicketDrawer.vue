<script setup lang="ts">
/*
 * Ticket im Ticket-Board (Schublade rechts). Alle Änderungen sammeln sich im Entwurf und gehen erst mit „Speichern“
 * raus, in einem Aufruf. Darüber steht, was sich ändert und ob die einreichende Person (genau eine) Nachricht bekommt.
 */
import { fmtBytes } from '@eudef/domain'
import { apiError, fmtWhen } from '~/utils/format'
import type { BoardWish, WishPull } from '~/utils/wish-types'
import {
  type StagedFile, WISH_FILES, WISH_KIND_LABEL, WISH_KIND_OPTIONS, WISH_KIND_PREFIX, WISH_PRIORITIES, WISH_PRIORITY_LABEL, WISH_PULL_LABEL,
  WISH_STATUS_LABEL, WISH_STATUSES, type WishKind, type WishPriority, type WishStatus, wishKeyClass, wishPullVariant,
} from '~/utils/wishes'

const props = defineProps<{ wish: BoardWish, superusers: { id: number, name: string }[], myId: number | null }>()
const emit = defineEmits<{ close: [], saved: [], deleted: [] }>()
const toast = useToast()

interface Draft {
  kind: WishKind
  status: WishStatus
  priority: WishPriority
  assigneeIds: number[]
  pulls: WishPull[]
  autoDone: boolean
  comment: string
  internal: boolean
  files: StagedFile[]
}
const fresh = (w: BoardWish): Draft => ({
  kind: w.kind, status: w.status, priority: w.priority, assigneeIds: w.assignees.map(a => a.id), pulls: [...w.pulls], autoDone: w.autoDone,
  comment: '', internal: false, files: [],
})
const d = ref<Draft>(fresh(props.wish))
// Neues Ticket geöffnet: Entwurf neu; dasselbe Ticket frisch geladen (nach dem Speichern): nur Felder abgleichen
watch(() => props.wish, (w, old) => {
  if (!old || old.id !== w.id) d.value = fresh(w)
})

const idList = (ids: number[]) => [...ids].sort((a, b) => a - b).join(',')
const pullNums = (p: WishPull[]) => p.map(x => x.number).sort((a, b) => a - b).join(',')
const changes = computed(() => {
  const w = props.wish
  const x = d.value
  const out: string[] = []
  if (x.kind !== w.kind) out.push(`Art ${WISH_KIND_LABEL[w.kind]} → ${WISH_KIND_LABEL[x.kind]}: neue Nummer ${WISH_KIND_PREFIX[x.kind]}-…, ${w.key} leitet weiter`)
  if (x.status !== w.status) out.push(`Stand ${WISH_STATUS_LABEL[w.status]} → ${WISH_STATUS_LABEL[x.status]}`)
  if (x.priority !== w.priority) out.push(`Priorität → ${WISH_PRIORITY_LABEL[x.priority]}`)
  const was = w.assignees.map(a => a.id)
  const nameOf = (id: number) => props.superusers.find(s => s.id === id)?.name ?? w.assignees.find(a => a.id === id)?.name ?? '?'
  const added = x.assigneeIds.filter(id => !was.includes(id))
  const removed = was.filter(id => !x.assigneeIds.includes(id))
  if (added.length || removed.length) out.push(`Zuständig: ${[...added.map(id => `+ ${nameOf(id)}`), ...removed.map(id => `− ${nameOf(id)}`)].join(', ')}${added.some(id => id !== props.myId) ? ' (bekommt Nachricht)' : ''}`)
  for (const p of x.pulls.filter(p => !w.pulls.some(q => q.number === p.number))) out.push(`PR #${p.number} verknüpfen`)
  for (const p of w.pulls.filter(p => !x.pulls.some(q => q.number === p.number))) out.push(`PR #${p.number} lösen`)
  if (x.autoDone !== w.autoDone) out.push(x.autoDone ? 'Automatisch umsetzen, sobald die PRs live sind' : 'Nicht automatisch umsetzen')
  const ok = x.files.filter(f => f.id)
  if (ok.length) {
    const intern = ok.filter(f => f.internal).length
    out.push(`${ok.length} ${ok.length === 1 ? 'Datei' : 'Dateien'} anhängen${intern ? ` (${intern} nur intern)` : ''}`)
  }
  if (x.comment.trim()) out.push(`${x.internal ? 'Interne Notiz' : `Antwort an ${w.by ?? 'die Person'}`}: „${x.comment.trim().slice(0, 60)}${x.comment.trim().length > 60 ? ' …' : ''}“`)
  return out
})
const dirty = computed(() => changes.value.length > 0)
const notifies = computed(() => {
  const x = d.value
  return x.status !== props.wish.status || (!!x.comment.trim() && !x.internal) || x.files.some(f => f.id && !f.internal)
})
const uploading = computed(() => d.value.files.some(f => !f.id && !f.error))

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

let resync = false
const busy = ref(false)
async function save() {
  const w = props.wish
  const x = d.value
  const body: Record<string, unknown> = {}
  if (x.kind !== w.kind) body.kind = x.kind
  if (x.status !== w.status) body.status = x.status
  if (x.priority !== w.priority) body.priority = x.priority
  if (idList(x.assigneeIds) !== idList(w.assignees.map(a => a.id))) body.assigneeIds = x.assigneeIds
  if (pullNums(x.pulls) !== pullNums(w.pulls)) body.pulls = x.pulls.map(p => p.number)
  if (x.autoDone !== w.autoDone) body.autoDone = x.autoDone
  if (x.comment.trim()) {
    body.comment = x.comment.trim()
    body.internal = x.internal
  }
  const files = x.files.filter(f => f.id).map(f => ({ id: f.id!, internal: f.internal }))
  if (files.length) body.files = files
  busy.value = true
  try {
    const r = await $fetch<{ notified: boolean, key: string, prComments: { posted: number[], skipped: number[], failed: number[] } | null }>(`/api/admin/wishes/${w.id}`, { method: 'PATCH', body })
    const pc = r.prComments
    const prNote = pc?.posted.length ? ` · Kommentar in ${pc.posted.map(n => `#${n}`).join(', ')}` : ''
    toast.add({ title: (r.notified ? `Gespeichert · 1 Benachrichtigung an ${w.by ?? 'die Person'}` : `Gespeichert · keine Benachrichtigung an ${w.by ?? 'die Person'}`) + prNote, color: 'success' })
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
  d.value = fresh(w)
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

/* Schließen mit ungespeicherten Änderungen fragt einmal nach */
const askClose = ref(false)
function tryClose() {
  if (dirty.value && !askClose.value) {
    askClose.value = true
    return
  }
  emit('close')
}
defineExpose({ tryClose })
const fileUrl = (id: number) => `/api/wishes/files/${id}`
</script>

<template>
  <aside
    class="fixed inset-y-0 right-0 z-50 flex w-[min(620px,100%)] flex-col overflow-y-auto border-l border-line bg-surface-100"
    :aria-label="`Ticket ${wish.key}`"
    data-testid="wish-drawer"
  >
    <div class="sticky top-0 z-10 flex items-center gap-3 border-b border-line bg-surface-100 px-5 py-3">
      <span
        class="font-mono text-[14px] font-medium tracking-[0.04em]"
        :class="wishKeyClass(wish.kind)"
        data-testid="wish-drawer-key"
      >{{ wish.key }}</span>
      <span
        v-if="wish.formerKey"
        class="text-[12px] text-ink-dim"
      >früher {{ wish.formerKey }}</span>
      <span class="flex-1" />
      <EuButton
        size="s"
        aria-label="Ticket schließen"
        @click="tryClose"
      >
        Schließen <EuGlyph name="x" />
      </EuButton>
    </div>

    <div class="flex flex-col gap-4 px-5 py-4">
      <EuNotice
        v-if="askClose"
        variant="warn"
      >
        <div class="flex flex-wrap items-center gap-2">
          <span class="flex-1">Ungespeicherte Änderungen verwerfen?</span>
          <EuButton
            size="s"
            @click="askClose = false"
          >
            Weiter bearbeiten
          </EuButton>
          <EuButton
            size="s"
            variant="danger"
            @click="emit('close')"
          >
            Verwerfen
          </EuButton>
        </div>
      </EuNotice>

      <div>
        <h2 class="m-0 font-display text-[24px] leading-tight font-bold uppercase">
          {{ wish.title }}
        </h2>
        <p class="m-0 mt-1 font-mono text-[12px] text-ink-dim">
          {{ WISH_KIND_LABEL[wish.kind] }} · eingereicht von {{ wish.by ?? 'Gelöschtes Mitglied' }}
        </p>
      </div>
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
              >{{ wish.page }}</NuxtLink>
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
        <span class="flex-1">{{ wish.by ?? 'Die Person' }} hat nachgefragt (siehe Verlauf).</span>
        <EuButton
          size="s"
          :disabled="busy"
          data-testid="wish-mark-read"
          @click="markRead"
        >
          Als gelesen markieren
        </EuButton>
      </div>

      <section class="flex flex-col gap-2">
        <EuLabel>BEARBEITUNG</EuLabel>
        <div class="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-3">
          <EuField
            label="Art"
            size="s"
          >
            <EuInput
              v-model="d.kind"
              as="select"
              size="s"
              data-testid="wish-kind"
            >
              <option
                v-for="k in WISH_KIND_OPTIONS"
                :key="k.key"
                :value="k.key"
              >
                {{ k.label }} ({{ WISH_KIND_PREFIX[k.key] }})
              </option>
            </EuInput>
          </EuField>
          <EuField
            label="Stand"
            size="s"
          >
            <EuInput
              v-model="d.status"
              as="select"
              size="s"
              data-testid="wish-status"
            >
              <option
                v-for="st in WISH_STATUSES"
                :key="st"
                :value="st"
              >
                {{ WISH_STATUS_LABEL[st] }}
              </option>
            </EuInput>
          </EuField>
          <EuField
            label="Priorität"
            size="s"
          >
            <EuInput
              v-model="d.priority"
              as="select"
              size="s"
              data-testid="wish-priority"
            >
              <option
                v-for="p in WISH_PRIORITIES"
                :key="p"
                :value="p"
              >
                {{ WISH_PRIORITY_LABEL[p] }}
              </option>
            </EuInput>
          </EuField>
          <EuField
            label="Zuständig"
            size="s"
            class="col-span-full"
          >
            <WishAssignees
              v-model="d.assigneeIds"
              :superusers="[...superusers, ...wish.assignees.filter(a => !superusers.some(s => s.id === a.id))]"
              :my-id="myId"
              testid="wish-assignees"
            />
          </EuField>
        </div>
      </section>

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

      <section class="flex flex-col">
        <EuLabel>VERLAUF</EuLabel>
        <p
          v-if="!wish.entries.length"
          class="m-0 pt-2 text-[12px] text-ink-dim"
        >
          Noch nichts passiert.
        </p>
        <ol class="m-0 list-none p-0">
          <li
            v-for="e in wish.entries"
            :key="e.id"
            class="border-t border-line py-2.5 text-[14px] first:border-t-0"
            data-testid="wish-entry"
          >
            <p
              v-if="e.type === 'event'"
              class="m-0 text-[13px] text-ink-muted"
            >
              {{ e.by }}: {{ e.body }}<EuChip
                v-if="e.internal"
                size="s"
                variant="dim"
                class="ml-2"
              >
                INTERN
              </EuChip> · <span class="font-mono text-[11px]">{{ fmtWhen(e.createdAt) }}</span>
            </p>
            <div
              v-else
              class="rounded-sm border px-3 py-2"
              :class="e.internal ? 'border-dashed border-gold-line bg-[rgba(224,164,58,0.08)]' : e.fromMember ? 'border-accent bg-accent-soft' : 'border-line bg-surface-200'"
            >
              <div class="mb-1 font-mono text-[11px] text-ink-dim">
                {{ e.by }} · {{ e.internal ? 'intern' : e.fromMember ? 'Nachfrage' : `an ${wish.by ?? 'die Person'}` }} · {{ fmtWhen(e.createdAt) }}
              </div>
              <div class="whitespace-pre-line">
                {{ e.body }}
              </div>
            </div>
          </li>
        </ol>
      </section>

      <section class="flex flex-col gap-2">
        <div
          class="inline-flex self-start overflow-hidden rounded-sm border border-line-control"
          role="group"
          aria-label="Kommentar-Art"
        >
          <button
            type="button"
            class="min-h-9 px-3 text-[13px] font-semibold"
            :class="!d.internal ? 'bg-surface-300 text-ink' : 'text-ink-muted'"
            :aria-pressed="!d.internal"
            data-testid="wish-comment-public"
            @click="d.internal = false"
          >
            An die Person
          </button>
          <button
            type="button"
            class="min-h-9 px-3 text-[13px] font-semibold"
            :class="d.internal ? 'bg-surface-300 text-ink' : 'text-ink-muted'"
            :aria-pressed="d.internal"
            data-testid="wish-comment-internal"
            @click="d.internal = true"
          >
            Interne Notiz
          </button>
        </div>
        <EuInput
          v-model="d.comment"
          as="textarea"
          rows="3"
          maxlength="5000"
          :placeholder="d.internal ? 'Nur Superuser sehen das. Löst keine Benachrichtigung aus.' : 'Antwort an die Person. Geht mit Stand und Dateien in EINE Benachrichtigung.'"
          aria-label="Kommentar"
          data-testid="wish-comment"
        />
      </section>

      <div
        v-if="dirty"
        class="flex flex-col gap-1 rounded-sm border border-accent bg-accent-soft px-3.5 py-3 text-[13px]"
        data-testid="wish-changes"
      >
        <strong>Beim Speichern</strong>
        <span
          v-for="c in changes"
          :key="c"
        >• {{ c }}</span>
        <span
          class="text-accent-text"
          data-testid="wish-notify-line"
        ><EuGlyph name="arrow-right" /> {{ notifies && wish.by ? `genau 1 Benachrichtigung an ${wish.by}` : `keine Benachrichtigung an ${wish.by ?? 'die einreichende Person'}` }}</span>
      </div>
    </div>

    <div class="sticky bottom-0 mt-auto flex flex-wrap items-center gap-2 border-t border-line bg-surface-100 px-5 py-3">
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
      <span class="flex-1" />
      <EuButton
        :disabled="!dirty || busy"
        @click="d = fresh(wish)"
      >
        Verwerfen
      </EuButton>
      <EuButton
        variant="primary"
        :disabled="!dirty || busy || uploading"
        data-testid="wish-save"
        @click="save"
      >
        {{ uploading ? 'Lädt hoch …' : 'Speichern' }}
      </EuButton>
    </div>
  </aside>
</template>
