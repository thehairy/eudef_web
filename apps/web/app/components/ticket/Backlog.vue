<script setup lang="ts">
/*
 * 09 Tickets › Backlog: links die Epics (Filter), rechts die offenen Releases („Nächster Deploy“ zuerst, dann die
 * geplanten nach Datum), darunter das Backlog (offen, ohne Release, Reihenfolge = Wichtigkeit) und eingeklappt die
 * live gegangenen Releases mit „Patchnotes-Entwurf“. Zeilen lassen sich mit der Maus in ein Release oder ins Backlog
 * ziehen; die Person bekommt dabei nur eine Nachricht, wenn sie das Release sehen darf (entscheidet der Server).
 */
import { TICKET_PATCHNOTES_FIELD } from '@eudef/domain'
import { apiError } from '~/utils/format'
import { fmtDueShort, ticketCategory, ticketStage } from '~/utils/tickets'
import type { BoardData, BoardWish, TicketRelease } from '~/utils/wish-types'

const props = defineProps<{ data: BoardData, visible: BoardWish[], myId: number | null }>()
const emit = defineEmits<{ open: [w: BoardWish], changed: [] }>()
const toast = useToast()
const cfg = computed(() => props.data.config)
const epicOn = computed(() => cfg.value.sys.epic.on)
const releaseOn = computed(() => cfg.value.sys.release.on)
const pointsOn = computed(() => cfg.value.sys.points.on)

const epicF = ref<number | null>(null)
watch(epicOn, on => !on && (epicF.value = null))
const inEpic = (w: BoardWish) => epicF.value === null || w.epicId === epicF.value
const isOpen = (w: BoardWish) => ticketCategory(w.status) !== 'closed'
const stageIdx = (w: BoardWish) => cfg.value.stages.findIndex(s => s.id === ticketStage(cfg.value, w).id)

/* ---------- Releases ---------- */

const openRels = computed(() => props.data.releases.filter(r => r.state !== 'live').sort((a, b) =>
  Number(b.state === 'next') - Number(a.state === 'next')
  || (a.plannedFor ?? '9999').localeCompare(b.plannedFor ?? '9999')
  || a.id - b.id))
const liveRels = computed(() => props.data.releases.filter(r => r.state === 'live'))
const nextRel = computed(() => openRels.value.find(r => r.state === 'next') ?? null)

function section(r: TicketRelease) {
  const ts = props.visible.filter(w => w.releaseId === r.id && inEpic(w)).sort((a, b) => stageIdx(a) - stageIdx(b) || a.id - b.id)
  const done = ts.filter(w => !isOpen(w)).length
  const test = ts.filter(w => ticketStage(cfg.value, w).id === 'test').length
  const points = ts.reduce((n, w) => n + (w.points ?? 0), 0)
  return { r, ts, done, test, points }
}
const openSections = computed(() => openRels.value.map(section))
const liveSections = computed(() => liveRels.value.map(section))
const pct = (n: number, total: number) => `${total ? (n / total) * 100 : 0}%`

/* „Deploy-PR anlegen →“: alle offenen Tickets im nächsten Deploy, unabhängig von den Filtern */
const deployHref = computed(() => {
  const ids = nextRel.value ? props.data.wishes.filter(w => w.releaseId === nextRel.value!.id && isOpen(w)).map(w => w.id) : []
  return ids.length ? `/entwickler/deploy?tickets=${ids.join(',')}` : null
})

/* ---------- Backlog ---------- */

/** Reihenfolge: sortierte (rank > 0) aufsteigend, danach nie sortierte, neueste zuerst */
function byRank(a: BoardWish, b: BoardWish) {
  if (a.rank && b.rank) return a.rank - b.rank
  if (a.rank || b.rank) return a.rank ? -1 : 1
  return b.createdAt.localeCompare(a.createdAt)
}
const inBacklog = (w: BoardWish) => isOpen(w) && (!releaseOn.value || !w.releaseId)
/** Neue Reihenfolge, bis die frischen Daten da sind (sonst springt die Zeile kurz zurück) */
const pending = ref<number[] | null>(null)
watch(() => props.data, () => (pending.value = null))
const fullOrder = computed(() => {
  const all = props.data.wishes.filter(inBacklog)
  if (pending.value) {
    const pos = new Map(pending.value.map((id, i) => [id, i]))
    return all.sort((a, b) => (pos.get(a.id) ?? 1e9) - (pos.get(b.id) ?? 1e9) || byRank(a, b))
  }
  return all.sort(byRank)
})
const backlog = computed(() => {
  const shown = new Set(props.visible.map(w => w.id))
  return fullOrder.value.filter(w => shown.has(w.id) && inEpic(w))
})

const busy = ref(false)
async function run<T>(fn: () => Promise<T>): Promise<T | undefined> {
  busy.value = true
  try {
    return await fn()
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
    return undefined
  }
  finally {
    busy.value = false
  }
}

/** Mit dem Nachbarn in der angezeigten Liste tauschen; gespeichert wird die ganze Reihenfolge des Backlogs */
async function move(w: BoardWish, dir: -1 | 1) {
  const shown = backlog.value
  const other = shown[shown.findIndex(x => x.id === w.id) + dir]
  if (!other || busy.value) return
  const ids = fullOrder.value.map(x => x.id)
  const i = ids.indexOf(w.id)
  const j = ids.indexOf(other.id)
  ids[i] = other.id
  ids[j] = w.id
  pending.value = ids
  const ok = await run(() => $fetch('/api/admin/tickets/rank', { method: 'POST', body: { ids } }))
  if (ok === undefined) pending.value = null
  else emit('changed')
}

async function setRelease(w: BoardWish, releaseId: number | null) {
  if (w.releaseId === releaseId || busy.value) return
  const name = releaseId === null ? 'Backlog' : props.data.releases.find(r => r.id === releaseId)?.name ?? 'Release'
  const r = await run(() => $fetch<{ notified?: boolean }>(`/api/admin/wishes/${w.id}`, { method: 'PATCH', body: { releaseId, notify: true } }))
  if (r === undefined) return
  toast.add({ title: `${w.key} → ${name}${r?.notified ? ` · 1 Nachricht an ${w.by ?? 'die Person'}` : ''}`, color: 'success' })
  emit('changed')
}

/* ---------- Ziehen (nur Maus) ---------- */

const dragId = ref<number | null>(null)
/** Ziel unter der Maus: Release-ID, 0 = Backlog */
const over = ref<number | null>(null)
function onDragStart(e: DragEvent, w: BoardWish) {
  dragId.value = w.id
  e.dataTransfer?.setData('text/plain', w.key)
  if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move'
}
function onDrop(target: number) {
  over.value = null
  const w = props.data.wishes.find(x => x.id === dragId.value)
  dragId.value = null
  if (w) void setRelease(w, target || null)
}
function onDragEnd() {
  dragId.value = null
  over.value = null
}

/* ---------- Releases anlegen und bearbeiten ---------- */

const relForm = ref<{ id: number | null, name: string, note: string, plannedFor: string } | null>(null)
const relDelete = ref(false)
function newRelease() {
  relForm.value = { id: null, name: '', note: '', plannedFor: '' }
  relDelete.value = false
}
function editRelease(r: TicketRelease) {
  relForm.value = { id: r.id, name: r.name, note: r.note, plannedFor: r.plannedFor ?? '' }
  relDelete.value = false
}
async function saveRelease() {
  const f = relForm.value
  if (!f || f.name.trim().length < 2) return
  const body = { name: f.name.trim(), note: f.note.trim(), plannedFor: f.plannedFor || null }
  const ok = await run<unknown>(() => (f.id === null
    ? $fetch('/api/admin/tickets/releases', { method: 'POST', body })
    : $fetch(`/api/admin/tickets/releases/${f.id}`, { method: 'PATCH', body })))
  if (ok === undefined) return
  toast.add({ title: f.id === null ? `Release „${body.name}“ angelegt` : `Release „${body.name}“ gespeichert`, color: 'success' })
  relForm.value = null
  emit('changed')
}
async function deleteRelease() {
  const f = relForm.value
  if (!f?.id) return
  const id = f.id
  const ok = await run(() => $fetch(`/api/admin/tickets/releases/${id}`, { method: 'DELETE' }))
  if (ok === undefined) return
  toast.add({ title: 'Release gelöscht, die Tickets sind wieder im Backlog', color: 'success' })
  relForm.value = null
  emit('changed')
}

/* ---------- Patchnotes-Entwurf (07.2 Redaktion) ---------- */

const forNotes = (r: TicketRelease) => props.data.wishes.filter(w => w.releaseId === r.id && w.status !== 'declined' && w.fields[TICKET_PATCHNOTES_FIELD] === true).length
const notesLink = ref<Record<number, string>>({})
async function patchnotes(r: TicketRelease) {
  const res = await run(() => $fetch<{ id: number, items: number | null, existing: boolean, link: string }>(`/api/admin/tickets/releases/${r.id}/patchnotes`, { method: 'POST' }))
  if (!res) return
  notesLink.value = { ...notesLink.value, [r.id]: res.link }
  toast.add({
    title: res.existing ? 'Es gibt schon einen Entwurf für dieses Release.' : `Patchnotes-Entwurf mit ${res.items} ${res.items === 1 ? 'Punkt' : 'Punkten'} angelegt.`,
    color: 'success',
  })
}

const STATE_CHIP = { next: { text: 'offen', variant: 'ok' }, planned: { text: 'geplant', variant: 'gold' }, live: { text: 'live', variant: 'free' } } as const
const PANEL = 'flex flex-col rounded-md border bg-surface-100'
</script>

<template>
  <div
    class="grid grid-cols-1 items-start gap-4"
    :class="epicOn && 'lg:grid-cols-[260px_minmax(0,1fr)]'"
    data-testid="ticket-backlog"
  >
    <TicketBacklogEpics
      v-if="epicOn"
      v-model="epicF"
      :data="data"
      @changed="emit('changed')"
    />

    <div class="flex min-w-0 flex-col gap-3">
      <template v-if="releaseOn">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span class="text-[12.5px] text-ink-muted">Zeilen mit der Maus in ein Release oder ins Backlog ziehen.</span>
          <EuButton
            size="s"
            data-testid="ticket-release-add"
            @click="relForm?.id === null ? (relForm = null) : newRelease()"
          >
            + Release
          </EuButton>
        </div>

        <form
          v-if="relForm"
          class="flex flex-col gap-2.5 rounded-md border border-line-control bg-surface-200 p-3"
          data-testid="ticket-release-form"
          @submit.prevent="saveRelease"
        >
          <EuLabel>{{ relForm.id === null ? 'NEUES RELEASE' : 'RELEASE BEARBEITEN' }}</EuLabel>
          <div class="grid grid-cols-1 gap-2.5 sm:grid-cols-[1fr_1fr_160px]">
            <EuField label="Name">
              <EuInput
                v-model="relForm.name"
                size="s"
                maxlength="80"
                placeholder="z. B. AAR 2.0"
                data-testid="ticket-release-name"
              />
            </EuField>
            <EuField label="Notiz (optional)">
              <EuInput
                v-model="relForm.note"
                size="s"
                maxlength="200"
                placeholder="z. B. nach der Kampagne"
              />
            </EuField>
            <EuField label="Geplant für">
              <EuInput
                v-model="relForm.plannedFor"
                size="s"
                type="date"
              />
            </EuField>
          </div>
          <div
            v-if="relDelete"
            class="flex flex-wrap items-center gap-2 rounded-sm border border-danger-text bg-danger-soft px-2.5 py-2 text-[12.5px] text-danger-text"
          >
            <span class="flex-1">Release löschen? Die Tickets gehen zurück ins Backlog.</span>
            <EuButton
              size="s"
              variant="ghost"
              @click="relDelete = false"
            >
              Abbrechen
            </EuButton>
            <EuButton
              size="s"
              variant="danger"
              :disabled="busy"
              data-testid="ticket-release-delete-confirm"
              @click="deleteRelease"
            >
              Löschen
            </EuButton>
          </div>
          <div
            v-else
            class="flex flex-wrap justify-end gap-2"
          >
            <EuButton
              v-if="relForm.id !== null"
              size="s"
              variant="danger"
              class="mr-auto"
              data-testid="ticket-release-delete"
              @click="relDelete = true"
            >
              Löschen
            </EuButton>
            <EuButton
              size="s"
              variant="ghost"
              @click="relForm = null"
            >
              Abbrechen
            </EuButton>
            <EuButton
              size="s"
              variant="primary"
              type="submit"
              :disabled="busy || relForm.name.trim().length < 2"
              data-testid="ticket-release-save"
            >
              {{ relForm.id === null ? 'Anlegen' : 'Speichern' }}
            </EuButton>
          </div>
        </form>

        <section
          v-for="s in openSections"
          :key="s.r.id"
          :class="[PANEL, over === s.r.id ? 'border-accent bg-accent-soft' : 'border-line']"
          :aria-label="s.r.name"
          data-testid="ticket-release"
          :data-state="s.r.state"
          :data-id="s.r.id"
          @dragover.prevent="over = s.r.id"
          @dragleave="over === s.r.id && (over = null)"
          @drop.prevent="onDrop(s.r.id)"
        >
          <div class="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 border-b border-line px-3.5 py-2.5">
            <b class="text-[14px]">{{ s.r.name }}</b>
            <EuChip
              size="s"
              :variant="STATE_CHIP[s.r.state].variant"
            >
              {{ STATE_CHIP[s.r.state].text }}
            </EuChip>
            <span
              v-if="s.r.plannedFor"
              class="font-mono text-[11px] text-ink-muted"
            >{{ fmtDueShort(s.r.plannedFor) }}{{ s.r.plannedFor.slice(0, 4) }}</span>
            <span class="text-[12px] text-ink-muted">{{ s.r.note }}</span>
            <span class="flex-1" />
            <span class="font-mono text-[11px] text-ink-muted">
              {{ s.ts.length }} {{ s.ts.length === 1 ? 'Ticket' : 'Tickets' }}<template v-if="pointsOn"> · {{ s.points }} Punkte</template> · {{ s.done + s.test }} fertig/im Test
            </span>
            <EuButton
              v-if="s.r.state === 'next'"
              size="s"
              variant="primary"
              :to="deployHref ?? undefined"
              :disabled="!deployHref"
              :title="deployHref ? 'Öffnet 02 Deploy mit diesen Tickets unter „Schließt“' : 'Keine offenen Tickets im nächsten Deploy'"
              data-testid="ticket-deploy-pr"
            >
              Deploy-PR anlegen <EuGlyph name="arrow-right" />
            </EuButton>
            <EuButton
              v-if="s.r.state === 'planned'"
              size="icon"
              variant="ghost"
              :aria-label="`${s.r.name} bearbeiten`"
              data-testid="ticket-release-edit"
              @click="relForm?.id === s.r.id ? (relForm = null) : editRelease(s.r)"
            >
              <EuGlyph name="pencil" />
            </EuButton>
          </div>
          <div class="px-3.5 pt-2.5">
            <span
              class="flex h-1.25 overflow-hidden rounded-full bg-surface-300"
              aria-hidden="true"
            >
              <i
                class="block h-full bg-ok-text"
                :style="{ width: pct(s.done, s.ts.length) }"
              />
              <i
                class="block h-full bg-rule-text"
                :style="{ width: pct(s.test, s.ts.length) }"
              />
            </span>
          </div>
          <div class="py-1.5">
            <TicketBacklogRow
              v-for="w in s.ts"
              :key="w.id"
              :data="data"
              :w="w"
              :my-id="myId"
              :dragging="dragId === w.id"
              @open="emit('open', w)"
              @dragstart="onDragStart($event, w)"
              @dragend="onDragEnd"
            />
            <p
              v-if="!s.ts.length"
              class="m-0 px-3.5 py-2.5 text-[12.5px] text-ink-dim"
            >
              Noch nichts eingeplant. Tickets aus dem Backlog hierher ziehen{{ s.r.state === 'next' ? ' oder dort „→ Deploy“ drücken' : '' }}.
            </p>
          </div>
        </section>
      </template>

      <section
        :class="[PANEL, over === 0 ? 'border-accent bg-accent-soft' : 'border-line']"
        aria-label="Backlog"
        data-testid="ticket-release"
        data-state="backlog"
        @dragover.prevent="over = 0"
        @dragleave="over === 0 && (over = null)"
        @drop.prevent="onDrop(0)"
      >
        <div class="flex flex-wrap items-center gap-x-2.5 gap-y-1 border-b border-line px-3.5 py-2.5">
          <b class="text-[14px]">Backlog</b>
          <span class="text-[12px] text-ink-muted">offen{{ releaseOn ? ', ohne Release' : '' }} · Reihenfolge = Wichtigkeit</span>
          <span class="flex-1" />
          <span class="font-mono text-[11px] text-ink-muted">{{ backlog.length }} {{ backlog.length === 1 ? 'Ticket' : 'Tickets' }}</span>
        </div>
        <div class="py-1.5">
          <TicketBacklogRow
            v-for="(w, i) in backlog"
            :key="w.id"
            :data="data"
            :w="w"
            :my-id="myId"
            ordered
            :first="i === 0"
            :last="i === backlog.length - 1"
            :can-next="releaseOn && !!nextRel"
            :busy="busy"
            :fixed="!releaseOn"
            :dragging="dragId === w.id"
            @open="emit('open', w)"
            @move="move(w, $event)"
            @next="setRelease(w, nextRel!.id)"
            @dragstart="onDragStart($event, w)"
            @dragend="onDragEnd"
          />
          <p
            v-if="!backlog.length"
            class="m-0 px-3.5 py-2.5 text-[12.5px] text-ink-dim"
          >
            Leer.
          </p>
        </div>
      </section>

      <details
        v-if="releaseOn && liveSections.length"
        class="rounded-md border border-line bg-surface-100"
        data-testid="ticket-live"
      >
        <summary class="flex cursor-pointer flex-wrap items-center gap-2.5 px-3.5 py-2.5">
          <b class="text-[14px]">Live gegangen</b>
          <span class="text-[12px] text-ink-muted">letzte Deploys mit ihren Tickets</span>
        </summary>
        <div class="flex flex-col gap-3 p-3">
          <section
            v-for="s in liveSections"
            :key="s.r.id"
            :class="[PANEL, 'border-line']"
            :aria-label="s.r.name"
            data-testid="ticket-release"
            data-state="live"
            :data-id="s.r.id"
          >
            <div class="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 border-b border-line px-3.5 py-2.5">
              <b class="text-[14px]">{{ s.r.name }}</b>
              <EuChip
                size="s"
                variant="free"
              >
                live
              </EuChip>
              <span class="text-[12px] text-ink-muted">{{ s.r.note }}</span>
              <span class="flex-1" />
              <span class="font-mono text-[11px] text-ink-muted">
                {{ s.ts.length }} {{ s.ts.length === 1 ? 'Ticket' : 'Tickets' }}<template v-if="pointsOn"> · {{ s.points }} Punkte</template>
              </span>
              <NuxtLink
                v-if="notesLink[s.r.id]"
                :to="notesLink[s.r.id]"
                class="text-[12px] text-accent-text"
                data-testid="ticket-patchnotes-link"
              >
                In der Redaktion öffnen <EuGlyph name="arrow-right" />
              </NuxtLink>
              <EuButton
                v-else
                size="s"
                :disabled="busy || !forNotes(s.r)"
                :title="forNotes(s.r) ? `${forNotes(s.r)} Tickets mit „Für Patchnotes = Ja“ als Entwurf in 07.2 Redaktion` : 'Kein Ticket ist „Für Patchnotes“ markiert'"
                data-testid="ticket-patchnotes"
                @click="patchnotes(s.r)"
              >
                Patchnotes-Entwurf
              </EuButton>
            </div>
            <div class="py-1.5">
              <TicketBacklogRow
                v-for="w in s.ts"
                :key="w.id"
                :data="data"
                :w="w"
                :my-id="myId"
                fixed
                @open="emit('open', w)"
              />
              <p
                v-if="!s.ts.length"
                class="m-0 px-3.5 py-2.5 text-[12.5px] text-ink-dim"
              >
                Keine Tickets (oder alle ausgefiltert).
              </p>
            </div>
          </section>
        </div>
      </details>
    </div>
  </div>
</template>
