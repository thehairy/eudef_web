<script setup lang="ts">
/*
 * Schublade › Aktivität: Reiter Alle / Kommentare / Verlauf (neueste oben) und darunter der Kommentar für das nächste
 * Speichern: „An die Person“ geht mit Stand und sichtbaren Feldern in EINE Nachricht, „Interne Notiz“ sehen nur
 * Superuser (@Name gibt einem Superuser eine Glocke). Schnellantworten kommen aus Konfiguration › Vorlagen.
 * Eigene Kommentare lassen sich nachträglich ändern (sofort gespeichert, ohne Benachrichtigung, mit „bearbeitet“).
 */
import { fmtWhen } from '~/utils/format'
import { ticketInitials, type TicketDraft } from '~/utils/tickets'
import type { BoardData, BoardWish } from '~/utils/wish-types'

const draft = defineModel<TicketDraft>('draft', { required: true })
const props = defineProps<{ data: BoardData, wish: BoardWish, myId: number | null }>()
const emit = defineEmits<{ changed: [] }>()
/** Kommentar, der gerade bearbeitet wird */
const editing = ref<number | null>(null)
watch(() => props.wish.id, () => {
  editing.value = null
})
function edited() {
  editing.value = null
  emit('changed')
}

type Tab = 'all' | 'comments' | 'history'
const tab = ref<Tab>('all')
const tabs = computed(() => [
  { key: 'all' as const, label: `Alle ${props.wish.entries.length}` },
  { key: 'comments' as const, label: `Kommentare ${props.wish.entries.filter(e => e.type === 'comment').length}` },
  { key: 'history' as const, label: 'Verlauf' },
])
const shown = computed(() => props.wish.entries
  .filter(e => tab.value === 'all' || (tab.value === 'comments' ? e.type === 'comment' : e.type === 'event'))
  .slice().reverse())

function onCanned(e: Event) {
  const el = e.target as HTMLSelectElement
  const c = props.data.config.canned.find(x => x.id === el.value)
  el.value = ''
  if (!c) return
  draft.value.comment = draft.value.comment.trim() ? `${draft.value.comment.trim()}\n\n${c.text}` : c.text
  draft.value.internal = false
}
/** @Name hervorheben (nur Anzeige) */
const parts = (body: string) => body.split(/(@[\p{L}\d_.-]+)/u).map(t => ({ t, at: t.startsWith('@') }))
</script>

<template>
  <section
    class="flex flex-col gap-2"
    data-testid="ticket-activity"
  >
    <div
      class="inline-flex self-start overflow-hidden rounded-sm border border-line-control"
      role="tablist"
      aria-label="Aktivität"
    >
      <button
        v-for="t in tabs"
        :key="t.key"
        type="button"
        role="tab"
        class="min-h-8 px-3 text-[12px] font-semibold"
        :class="tab === t.key ? 'bg-surface-300 text-ink' : 'text-ink-muted'"
        :aria-selected="tab === t.key"
        :data-testid="`ticket-activity-${t.key}`"
        @click="tab = t.key"
      >
        {{ t.label }}
      </button>
    </div>

    <div class="flex flex-col gap-2">
      <div
        class="inline-flex flex-wrap items-center gap-2"
      >
        <div
          class="inline-flex overflow-hidden rounded-sm border border-line-control"
          role="group"
          aria-label="Kommentar-Art"
        >
          <button
            type="button"
            class="min-h-8 px-3 text-[12px] font-semibold"
            :class="!draft.internal ? 'bg-surface-300 text-ink' : 'text-ink-muted'"
            :aria-pressed="!draft.internal"
            data-testid="wish-comment-public"
            @click="draft.internal = false"
          >
            An {{ wish.by ?? 'die Person' }}
          </button>
          <button
            type="button"
            class="min-h-8 px-3 text-[12px] font-semibold"
            :class="draft.internal ? 'bg-surface-300 text-ink' : 'text-ink-muted'"
            :aria-pressed="draft.internal"
            data-testid="wish-comment-internal"
            @click="draft.internal = true"
          >
            Interne Notiz
          </button>
        </div>
        <span class="flex-1" />
        <select
          v-if="data.config.canned.length"
          class="box-border min-h-8 max-w-full min-w-0 rounded-md border border-line-control bg-bg px-2 text-[12px] text-ink-soft [color-scheme:dark]"
          aria-label="Schnellantwort einfügen"
          data-testid="ticket-canned"
          @change="onCanned"
        >
          <option value="">
            Schnellantwort …
          </option>
          <option
            v-for="c in data.config.canned"
            :key="c.id"
            :value="c.id"
          >
            {{ c.name }}
          </option>
        </select>
      </div>
      <EuInput
        v-model="draft.comment"
        as="textarea"
        rows="3"
        maxlength="5000"
        :placeholder="draft.internal ? 'Nur Superuser sehen das. Mit @Name bekommt ein Superuser eine Glocke.' : 'Antwort an die Person. Geht mit Stand und Feldern in EINE Benachrichtigung.'"
        aria-label="Kommentar"
        data-testid="wish-comment"
        :class="draft.internal && 'border-dashed border-gold-line'"
      />
    </div>

    <p
      v-if="!shown.length"
      class="m-0 text-[12px] text-ink-dim"
    >
      Noch nichts passiert.
    </p>
    <ol class="m-0 flex list-none flex-col p-0">
      <li
        v-for="e in shown"
        :key="e.id"
        class="border-t border-line py-2.5 text-[14px] first:border-t-0"
        data-testid="wish-entry"
      >
        <p
          v-if="e.type === 'event'"
          class="m-0 text-[13px] text-ink-muted"
        >
          <span class="mr-1 text-ink-dim">•</span>{{ e.by }}: {{ e.body }}<EuChip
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
          class="flex gap-2.5"
        >
          <span
            class="grid size-7 shrink-0 place-items-center rounded-full text-[11px] font-semibold"
            :class="e.fromMember ? 'bg-[rgba(224,164,58,0.18)] text-gold-text' : 'bg-surface-300 text-ink-soft'"
          >{{ ticketInitials(e.by) }}</span>
          <div
            class="min-w-0 flex-1 rounded-sm border px-3 py-2"
            :class="e.internal ? 'border-dashed border-gold-line bg-[rgba(224,164,58,0.08)]' : e.fromMember ? 'border-accent bg-accent-soft' : 'border-line bg-surface-200'"
          >
            <div class="mb-1 flex items-baseline gap-2 font-mono text-[11px] text-ink-dim">
              <span class="min-w-0 flex-1">
                {{ e.by }} · {{ e.internal ? 'intern' : e.fromMember ? 'Nachfrage' : `an ${wish.by ?? 'die Person'}` }} · {{ fmtWhen(e.createdAt) }}<span
                  v-if="e.editedAt"
                  :title="`Bearbeitet ${fmtWhen(e.editedAt)}`"
                  data-testid="wish-entry-edited"
                > · bearbeitet</span>
              </span>
              <button
                v-if="myId !== null && e.authorId === myId && editing !== e.id"
                type="button"
                class="shrink-0 font-sans text-[12px] font-semibold text-ink-muted hover:text-ink"
                :aria-label="`${e.internal ? 'Notiz' : 'Nachricht'} bearbeiten`"
                data-testid="wish-entry-edit-open"
                @click="editing = e.id"
              >
                Bearbeiten
              </button>
            </div>
            <WishEntryEdit
              v-if="editing === e.id"
              :body="e.body"
              :url="`/api/admin/wishes/${wish.id}/entries/${e.id}`"
              @saved="edited"
              @cancel="editing = null"
            />
            <div
              v-else
              class="break-words whitespace-pre-line"
            >
              <span
                v-for="(p, i) in parts(e.body)"
                :key="i"
                :class="p.at && 'font-bold text-accent-text'"
              >{{ p.t }}</span>
            </div>
          </div>
        </div>
      </li>
    </ol>
  </section>
</template>
