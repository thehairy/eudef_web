<script setup lang="ts">
/*
 * 09 Tickets › Backlog, linke Spalte: Epics mit Fortschritt (zählt alle Tickets des Epics, unabhängig von den Filtern).
 * Klick filtert die rechte Seite. Anlegen, Umbenennen, Farbe, Abschließen und Löschen direkt hier (Löschen mit
 * Rückfrage; die Tickets bleiben und verlieren nur die Zuordnung).
 */
import { apiError } from '~/utils/format'
import { EPIC_COLORS, ticketCategory } from '~/utils/tickets'
import type { BoardData, TicketEpic } from '~/utils/wish-types'

const props = defineProps<{ data: BoardData }>()
const emit = defineEmits<{ changed: [] }>()
const filter = defineModel<number | null>({ default: null })
const toast = useToast()

const rows = computed(() => [...props.data.epics].sort((a, b) => Number(a.closed) - Number(b.closed)).map((e) => {
  const ts = props.data.wishes.filter(w => w.epicId === e.id)
  const done = ts.filter(w => ticketCategory(w.status) === 'closed').length
  const active = ts.filter(w => ticketCategory(w.status) === 'active').length
  return { e, total: ts.length, done, active }
}))
const pct = (n: number, total: number) => `${total ? (n / total) * 100 : 0}%`

/* Anlegen und Bearbeiten (eine Form für beides) */
const form = ref<{ id: number | null, title: string, color: string, closed: boolean } | null>(null)
const confirmDelete = ref(false)
const busy = ref(false)
function startNew() {
  form.value = { id: null, title: '', color: EPIC_COLORS[props.data.epics.length % EPIC_COLORS.length]!, closed: false }
  confirmDelete.value = false
}
function startEdit(e: TicketEpic) {
  form.value = { id: e.id, title: e.title, color: e.color, closed: e.closed }
  confirmDelete.value = false
}
async function call(fn: () => Promise<unknown>, ok: string) {
  busy.value = true
  try {
    await fn()
    toast.add({ title: ok, color: 'success' })
    form.value = null
    emit('changed')
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = false
  }
}
function save() {
  const f = form.value
  if (!f || f.title.trim().length < 2) return
  const body = { title: f.title.trim(), color: f.color }
  if (f.id === null) return call(() => $fetch('/api/admin/tickets/epics', { method: 'POST', body }), `Epic „${body.title}“ angelegt`)
  return call(() => $fetch(`/api/admin/tickets/epics/${f.id}`, { method: 'PATCH', body: { ...body, closed: f.closed } }), `Epic „${body.title}“ gespeichert`)
}
function remove() {
  const f = form.value
  if (!f?.id) return
  const id = f.id
  if (filter.value === id) filter.value = null
  return call(() => $fetch(`/api/admin/tickets/epics/${id}`, { method: 'DELETE' }), 'Epic gelöscht, Tickets bleiben')
}
const ROW = 'flex w-full cursor-pointer flex-col gap-1.5 rounded-sm border px-3 py-2.5 text-left'
</script>

<template>
  <section
    class="flex flex-col rounded-md border border-line bg-surface-100"
    aria-label="Epics"
  >
    <div class="flex items-center gap-2 border-b border-line px-3 py-2.5">
      <EuLabel class="flex-1">
        EPICS
      </EuLabel>
      <EuButton
        size="s"
        variant="ghost"
        data-testid="ticket-epic-add"
        @click="startNew"
      >
        + Epic
      </EuButton>
    </div>
    <div class="flex flex-col gap-0.5 p-1.5">
      <button
        type="button"
        :class="[ROW, filter === null ? 'border-accent bg-accent-soft' : 'border-transparent hover:bg-surface-200']"
        :aria-pressed="filter === null"
        data-testid="ticket-epic-all"
        @click="filter = null"
      >
        <b class="text-[13px]">Alle Tickets</b>
      </button>

      <form
        v-if="form && form.id === null"
        class="flex flex-col gap-2 rounded-sm border border-line-control bg-bg p-2.5"
        data-testid="ticket-epic-form"
        @submit.prevent="save"
      >
        <EuInput
          v-model="form.title"
          size="s"
          maxlength="120"
          placeholder="Titel, z. B. AAR überarbeiten"
          aria-label="Titel des Epics"
          data-testid="ticket-epic-title"
        />
        <div
          class="flex flex-wrap gap-1.5"
          role="radiogroup"
          aria-label="Farbe"
        >
          <button
            v-for="c in EPIC_COLORS"
            :key="c"
            type="button"
            role="radio"
            :aria-checked="form.color === c"
            :aria-label="`Farbe ${c}`"
            class="size-6 cursor-pointer rounded-sm border-2"
            :class="form.color === c ? 'border-ink' : 'border-transparent'"
            :style="{ background: c }"
            @click="form.color = c"
          />
        </div>
        <div class="flex justify-end gap-2">
          <EuButton
            size="s"
            variant="ghost"
            @click="form = null"
          >
            Abbrechen
          </EuButton>
          <EuButton
            size="s"
            variant="primary"
            type="submit"
            :disabled="busy || form.title.trim().length < 2"
            data-testid="ticket-epic-save"
          >
            Anlegen
          </EuButton>
        </div>
      </form>

      <div
        v-for="r in rows"
        :key="r.e.id"
        class="flex flex-col"
        data-testid="ticket-epic-row"
        :data-key="r.e.key"
      >
        <div class="relative">
          <button
            type="button"
            :class="[ROW, filter === r.e.id ? 'border-accent bg-accent-soft' : 'border-transparent hover:bg-surface-200', r.e.closed && 'opacity-60']"
            :aria-pressed="filter === r.e.id"
            @click="filter = filter === r.e.id ? null : r.e.id"
          >
            <span class="flex items-center gap-2 pr-8">
              <i
                class="inline-block size-2.5 shrink-0 rounded-[2px]"
                :style="{ background: r.e.color }"
              />
              <b class="min-w-0 flex-1 truncate text-[13px]">{{ r.e.title }}</b>
              <span class="font-mono text-[11px] text-ink-dim">{{ r.e.key }}</span>
            </span>
            <span
              class="flex h-1.25 overflow-hidden rounded-full bg-surface-300"
              aria-hidden="true"
            >
              <i
                class="block h-full bg-ok-text"
                :style="{ width: pct(r.done, r.total) }"
              />
              <i
                class="block h-full bg-accent"
                :style="{ width: pct(r.active, r.total) }"
              />
            </span>
            <span class="text-[12px] text-ink-muted">
              {{ r.done }} von {{ r.total }} erledigt · {{ r.active }} in Arbeit<template v-if="r.e.closed"> · abgeschlossen</template>
            </span>
          </button>
          <button
            type="button"
            class="absolute top-2 right-2 grid size-7 cursor-pointer place-items-center rounded-sm border-0 bg-transparent text-ink-dim hover:bg-surface-300 hover:text-ink"
            :aria-label="`${r.e.key} bearbeiten`"
            data-testid="ticket-epic-edit"
            @click="form?.id === r.e.id ? (form = null) : startEdit(r.e)"
          >
            <EuGlyph name="pencil" />
          </button>
        </div>
        <form
          v-if="form && form.id === r.e.id"
          class="mt-1 flex flex-col gap-2 rounded-sm border border-line-control bg-bg p-2.5"
          data-testid="ticket-epic-form"
          @submit.prevent="save"
        >
          <EuInput
            v-model="form.title"
            size="s"
            maxlength="120"
            aria-label="Titel des Epics"
          />
          <div
            class="flex flex-wrap gap-1.5"
            role="radiogroup"
            aria-label="Farbe"
          >
            <button
              v-for="c in EPIC_COLORS"
              :key="c"
              type="button"
              role="radio"
              :aria-checked="form.color === c"
              :aria-label="`Farbe ${c}`"
              class="size-6 cursor-pointer rounded-sm border-2"
              :class="form.color === c ? 'border-ink' : 'border-transparent'"
              :style="{ background: c }"
              @click="form.color = c"
            />
          </div>
          <label class="flex cursor-pointer items-center gap-2 text-[13px] text-ink">
            <input
              v-model="form.closed"
              type="checkbox"
              class="size-4 accent-[var(--accent)]"
            > Abgeschlossen
          </label>
          <div
            v-if="confirmDelete"
            class="flex flex-wrap items-center gap-2 rounded-sm border border-danger-text bg-danger-soft px-2.5 py-2 text-[12.5px] text-danger-text"
          >
            <span class="flex-1">Epic löschen? Die Tickets bleiben, nur die Zuordnung fällt weg.</span>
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
              data-testid="ticket-epic-delete-confirm"
              @click="remove"
            >
              Löschen
            </EuButton>
          </div>
          <div
            v-else
            class="flex flex-wrap justify-end gap-2"
          >
            <EuButton
              size="s"
              variant="danger"
              class="mr-auto"
              data-testid="ticket-epic-delete"
              @click="confirmDelete = true"
            >
              Löschen
            </EuButton>
            <EuButton
              size="s"
              variant="ghost"
              @click="form = null"
            >
              Abbrechen
            </EuButton>
            <EuButton
              size="s"
              variant="primary"
              type="submit"
              :disabled="busy || form.title.trim().length < 2"
              data-testid="ticket-epic-save"
            >
              Speichern
            </EuButton>
          </div>
        </form>
      </div>
      <p
        v-if="!rows.length && !form"
        class="m-0 px-3 py-2 text-[12.5px] text-ink-dim"
      >
        Noch keine Epics.
      </p>
    </div>
    <div class="border-t border-line p-3">
      <EuNotice variant="info">
        <span class="text-[12px]">Ein <b>Epic</b> bündelt zusammengehörige Tickets (z. B. die Schritte eines größeren Umbaus). Ein <b>Release</b> ist ein Deploy: was mit dem nächsten Deploy-PR live gehen soll.</span>
      </EuNotice>
    </div>
  </section>
</template>
