<script setup lang="ts">
/*
 * 09 Tickets › Backlog: eine Ticket-Zeile (in einem Release oder im Backlog). Ziehen geht nur mit der Maus; ohne Maus
 * helfen ▲▼ und „→ Deploy“ im Backlog bzw. die Massenbearbeitung in der Liste.
 */
import { stageVariant, ticketInitials, ticketStage } from '~/utils/tickets'
import type { BoardData, BoardWish } from '~/utils/wish-types'
import { WISH_PRIORITY_LABEL, wishKeyClass, wishPriorityClass } from '~/utils/wishes'

const props = defineProps<{
  data: BoardData
  w: BoardWish
  myId: number | null
  /** ▲▼ und „→ Deploy“ zeigen (nur im Backlog) */
  ordered?: boolean
  first?: boolean
  last?: boolean
  /** gibt es einen „Nächsten Deploy“? */
  canNext?: boolean
  busy?: boolean
  dragging?: boolean
  /** nicht ziehbar (live gegangene Releases) */
  fixed?: boolean
}>()
const emit = defineEmits<{ open: [], move: [dir: -1 | 1], next: [], dragstart: [e: DragEvent], dragend: [] }>()
const cfg = computed(() => props.data.config)
const comp = computed(() => (cfg.value.sys.component.on ? cfg.value.components.find(c => c.id === props.w.component) ?? null : null))
const stage = computed(() => ticketStage(cfg.value, props.w))
const ORD = 'cursor-pointer rounded-sm border border-line-control bg-bg px-1.5 py-0.5 text-[11px] text-ink-soft hover:text-ink disabled:cursor-not-allowed disabled:opacity-40'
</script>

<template>
  <div
    class="flex cursor-pointer flex-wrap items-center gap-x-2.5 gap-y-1.5 border-b border-line px-3 py-2 text-[13px] last:border-b-0 hover:bg-surface-200"
    :class="dragging && 'opacity-50'"
    :draggable="!fixed"
    data-testid="ticket-backlog-row"
    :data-key="w.key"
    @click="emit('open')"
    @dragstart="emit('dragstart', $event)"
    @dragend="emit('dragend')"
  >
    <span
      v-if="!fixed"
      class="cursor-grab text-ink-dim max-sm:hidden"
      title="Ziehen: in ein Release oder ins Backlog"
      aria-hidden="true"
    ><EuGlyph name="grip" /></span>
    <span
      class="w-[64px] shrink-0 font-mono text-[12px] font-medium tracking-[0.04em]"
      :class="wishKeyClass(w.kind)"
    >{{ w.key }}</span>
    <button
      type="button"
      class="min-w-[140px] flex-1 cursor-pointer border-0 bg-transparent p-0 text-left text-[13px] font-semibold text-ink hover:text-accent-text"
      @click.stop="emit('open')"
    >
      {{ w.title }}
    </button>
    <span
      v-if="comp"
      class="inline-flex items-center gap-1.5 text-[12px] text-ink-muted max-md:hidden"
    ><i
      class="inline-block size-2 rounded-full"
      :style="{ background: comp.color }"
    />{{ comp.name }}</span>
    <span
      class="inline-flex items-center gap-1 font-mono text-[11px] text-ink-muted max-md:hidden"
      :title="`Priorität ${WISH_PRIORITY_LABEL[w.priority]}`"
    ><i
      class="inline-block size-2 rounded-[1px]"
      :class="wishPriorityClass(w.priority)"
    />{{ WISH_PRIORITY_LABEL[w.priority] }}</span>
    <span
      v-if="cfg.sys.points.on && w.points !== null"
      class="rounded-full bg-surface-300 px-1.5 font-mono text-[11px] text-ink-soft"
      :title="`${w.points} Punkte`"
    >{{ w.points }}</span>
    <EuChip
      size="s"
      :variant="stageVariant(stage)"
    >
      {{ stage.name }}
    </EuChip>
    <span
      class="flex shrink-0 -space-x-1.5"
      :title="w.assignees.length ? `Zuständig: ${w.assignees.map(a => a.name).join(', ')}` : 'Niemand zuständig'"
    >
      <span
        v-for="a in w.assignees.slice(0, 3)"
        :key="a.id"
        class="grid size-6 place-items-center rounded-full bg-surface-300 text-[10px] font-semibold text-ink-soft ring-2 ring-surface-100"
        :class="a.id === myId && 'bg-accent-soft text-accent-text'"
      >{{ ticketInitials(a.name) }}</span>
      <span
        v-if="!w.assignees.length"
        class="grid size-6 place-items-center rounded-full bg-surface-300 text-[10px] font-semibold text-ink-dim"
      >–</span>
    </span>
    <span
      v-if="ordered"
      class="flex shrink-0 items-center gap-1"
      @click.stop
    >
      <button
        type="button"
        :class="ORD"
        :disabled="first || busy"
        :aria-label="`${w.key} nach oben`"
        data-testid="ticket-backlog-up"
        @click="emit('move', -1)"
      >▲</button>
      <button
        type="button"
        :class="ORD"
        :disabled="last || busy"
        :aria-label="`${w.key} nach unten`"
        data-testid="ticket-backlog-down"
        @click="emit('move', 1)"
      >▼</button>
      <button
        v-if="canNext"
        type="button"
        :class="ORD"
        :disabled="busy"
        :title="`${w.key} in den nächsten Deploy`"
        data-testid="ticket-backlog-next"
        @click="emit('next')"
      >→ Deploy</button>
    </span>
  </div>
</template>
