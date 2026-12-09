<script setup lang="ts">
/*
 * Schublade › Verknüpfte Tickets: blockiert / wird blockiert von / hängt zusammen / Duplikat. Die Gegenrichtung
 * erscheint im anderen Ticket von selbst. Regel „Duplikat“ (Konfiguration › Workflow) lehnt dieses Ticket beim
 * Speichern ab und schreibt der Person einmal, wo es weitergeht.
 */
import { stageVariant, TICKET_LINK_LABEL, type TicketDraft, type TicketLinkView, ticketStage } from '~/utils/tickets'
import type { BoardData, BoardWish } from '~/utils/wish-types'
import { wishKeyClass } from '~/utils/wishes'

const draft = defineModel<TicketDraft>('draft', { required: true })
const props = defineProps<{ data: BoardData, wish: BoardWish }>()
const emit = defineEmits<{ open: [key: string] }>()

const VIEWS: TicketLinkView[] = ['blocks', 'blockedBy', 'relates', 'duplicates', 'duplicatedBy']
const adding = ref(false)
const view = ref<TicketLinkView>('relates')
const q = ref('')
const byId = (id: number) => props.data.wishes.find(w => w.id === id)
const hits = computed(() => {
  const words = q.value.trim().toLowerCase().split(/\s+/).filter(Boolean)
  return props.data.wishes
    .filter(w => w.id !== props.wish.id && !draft.value.links.some(l => l.id === w.id))
    .filter(w => words.every(t => `${w.key} ${w.formerKey ?? ''} ${w.title}`.toLowerCase().includes(t)))
    .slice(0, 6)
})
function add(w: BoardWish) {
  draft.value.links = [...draft.value.links, { view: view.value, label: TICKET_LINK_LABEL[view.value], id: w.id, key: w.key, title: w.title, status: w.status, stage: w.stage }]
  q.value = ''
  adding.value = false
}
function remove(id: number) {
  draft.value.links = draft.value.links.filter(l => l.id !== id)
}
const stageOfLink = (id: number) => {
  const w = byId(id)
  return w ? ticketStage(props.data.config, w) : null
}
</script>

<template>
  <section
    class="flex flex-col gap-2"
    data-testid="ticket-links"
  >
    <div class="flex items-center gap-2">
      <EuLabel class="flex-1">
        VERKNÜPFTE TICKETS
      </EuLabel>
      <EuButton
        v-if="!adding"
        size="s"
        variant="ghost"
        data-testid="ticket-link-add"
        @click="adding = true"
      >
        + Verknüpfung
      </EuButton>
    </div>
    <ul
      v-if="draft.links.length"
      class="m-0 flex list-none flex-col gap-1 p-0"
    >
      <li
        v-for="l in draft.links"
        :key="l.id"
        class="flex items-center gap-2 rounded-sm border border-line bg-bg px-2.5 py-1.5 text-[13px]"
        data-testid="ticket-link"
      >
        <span class="w-36 shrink-0 text-[12px] text-ink-muted">{{ TICKET_LINK_LABEL[l.view] }}</span>
        <button
          type="button"
          class="flex min-w-0 flex-1 items-center gap-2 text-left hover:underline"
          @click="emit('open', l.key)"
        >
          <span
            class="font-mono text-[12px]"
            :class="byId(l.id) ? wishKeyClass(byId(l.id)!.kind) : 'text-ink-muted'"
          >{{ l.key }}</span>
          <span class="truncate font-semibold">{{ l.title }}</span>
        </button>
        <EuChip
          v-if="stageOfLink(l.id)"
          size="s"
          :variant="stageVariant(stageOfLink(l.id)!)"
        >
          {{ stageOfLink(l.id)!.name }}
        </EuChip>
        <button
          type="button"
          class="grid size-6 place-items-center rounded-sm text-ink-dim hover:bg-surface-300 hover:text-ink"
          :aria-label="`Verknüpfung mit ${l.key} lösen`"
          @click="remove(l.id)"
        >
          <EuGlyph name="x" />
        </button>
      </li>
    </ul>
    <div
      v-if="adding"
      class="flex flex-col gap-1.5 rounded-sm border border-line-control bg-surface-200 p-2"
    >
      <div class="flex flex-wrap gap-2">
        <EuInput
          v-model="view"
          as="select"
          size="s"
          aria-label="Art der Verknüpfung"
          data-testid="ticket-link-view"
        >
          <option
            v-for="v in VIEWS"
            :key="v"
            :value="v"
          >
            {{ wish.key }} {{ TICKET_LINK_LABEL[v] }} …
          </option>
        </EuInput>
        <EuInput
          v-model="q"
          size="s"
          type="search"
          class="min-w-0 flex-1"
          placeholder="Ticket suchen: Nummer oder Titel"
          aria-label="Ticket suchen"
          data-testid="ticket-link-search"
        />
        <EuButton
          size="s"
          variant="ghost"
          @click="adding = false; q = ''"
        >
          Abbrechen
        </EuButton>
      </div>
      <button
        v-for="w in hits"
        :key="w.id"
        type="button"
        class="flex items-center gap-2 rounded-xs px-2 py-1.5 text-left text-[13px] hover:bg-surface-300"
        data-testid="ticket-link-hit"
        @click="add(w)"
      >
        <span
          class="font-mono text-[12px]"
          :class="wishKeyClass(w.kind)"
        >{{ w.key }}</span>
        <span class="truncate">{{ w.title }}</span>
      </button>
      <p
        v-if="view === 'duplicates' && data.config.rules.duplicate && wish.status !== 'done' && wish.status !== 'declined'"
        class="m-0 text-[12px] text-gold-text"
      >
        Regel „Duplikat“: {{ wish.key }} wird beim Speichern abgelehnt, {{ wish.by ?? 'die Person' }} bekommt einen Hinweis auf das andere Ticket.
      </p>
    </div>
  </section>
</template>
