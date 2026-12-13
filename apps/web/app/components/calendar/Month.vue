<script setup lang="ts">
/*
 * 02.3 Kalender, Monat: Raster Mo–So mit Kalenderwoche vorne. Je Tag Sperrtag, Termine nach Beginn sortiert,
 * beantragte Verschiebungen als Schatten und „+ vorplanen“, solange der Tag planbar ist (mehrere Einträge je Tag,
 * zeitlich ohne Überschneidung). Eigene kommende Einträge lassen sich auf einen anderen Tag ziehen (Uhrzeit bleibt).
 */
import type { CalBlock, CalItem } from '~/utils/mission-calendar'
import { kwOf, MONTHS, PAST_COLOR, statusOf, typeColor } from '~/utils/mission-calendar'

const props = defineProps<{
  month: string
  weeks: string[][]
  items: CalItem[]
  hidden: Record<string, number>
  blocks: CalBlock[]
  today: string
  until: string
  canAdd: boolean
  canBlock: boolean
}>()
const emit = defineEmits<{ open: [item: CalItem], block: [block: CalBlock], add: [day: string], drop: [key: string, day: string] }>()

const byDay = computed(() => {
  const m = new Map<string, CalItem[]>()
  for (const i of props.items) {
    const list = m.get(i.day) ?? []
    list.push(i)
    m.set(i.day, list)
  }
  for (const list of m.values()) list.sort((a, b) => a.start.localeCompare(b.start))
  return m
})
const blockOf = computed(() => new Map(props.blocks.map(b => [b.day, b])))
const ghosts = computed(() => {
  const m = new Map<string, CalItem[]>()
  for (const i of props.items) {
    if (i.change?.kind !== 'move') continue
    const list = m.get(i.change.day) ?? []
    list.push(i)
    m.set(i.change.day, list)
  }
  return m
})
const plannable = (d: string) => d >= props.today && d <= props.until && !blockOf.value.has(d)
const dayNo = (d: string) => Number(d.slice(8))
const inMonth = (d: string) => d.slice(0, 7) === props.month

const dragKey = ref<string | null>(null)
const over = ref<string | null>(null)
function onDragStart(e: DragEvent, i: CalItem) {
  dragKey.value = i.key
  e.dataTransfer?.setData('text/plain', i.key)
  if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move'
}
function onDrop(e: DragEvent, d: string) {
  e.preventDefault()
  const key = dragKey.value ?? e.dataTransfer?.getData('text/plain')
  over.value = null
  dragKey.value = null
  if (key) emit('drop', key, d)
}
function evStyle(i: CalItem) {
  return { '--c': i.past ? PAST_COLOR[i.past] : i.masked ? 'var(--line-control)' : typeColor(i.type) }
}
</script>

<template>
  <div>
    <div
      class="grid grid-cols-[52px_repeat(7,minmax(0,1fr))] overflow-hidden rounded-md border border-line bg-surface-200"
      role="grid"
      data-testid="cal-month"
    >
      <div class="border-b border-line bg-surface-100 px-2 py-2.5 font-mono text-[11px] tracking-[0.1em] text-ink-dim uppercase">
        KW
      </div>
      <div
        v-for="x in ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']"
        :key="x"
        class="border-b border-line bg-surface-100 px-2 py-2.5 font-mono text-[11px] tracking-[0.1em] text-ink-dim uppercase"
      >
        {{ x }}
      </div>
      <template
        v-for="week in weeks"
        :key="week[0]"
      >
        <div class="flex justify-center border-r border-b border-line bg-surface-100 pt-2.5 font-mono text-[11px] text-ink-dim">
          {{ kwOf(week[0]!) }}
        </div>
        <div
          v-for="(d, i) in week"
          :key="d"
          class="group relative box-border flex min-h-[118px] flex-col gap-1 border-b border-line px-1.5 pt-1.5 pb-2"
          :class="[
            i < 6 ? 'border-r' : '',
            !inMonth(d) ? 'bg-[rgba(0,0,0,0.18)]' : d < today ? 'bg-[rgba(0,0,0,0.22)]' : '',
            d > until ? 'bg-[repeating-linear-gradient(135deg,transparent_0_7px,rgba(255,255,255,0.035)_7px_14px)]' : '',
            canAdd && plannable(d) ? 'cursor-pointer hover:bg-accent-soft' : '',
            over === d ? 'outline-2 -outline-offset-3 outline-accent outline-dashed bg-accent-soft' : '',
          ]"
          :data-day="d"
          :data-testid="`cal-day-${d}`"
          :title="d > until ? `Nach der Freigabegrenze – noch nicht planbar` : undefined"
          @click.self="canAdd && plannable(d) && emit('add', d)"
          @dragover.prevent="dragKey && plannable(d) && (over = d)"
          @dragleave="over === d && (over = null)"
          @drop="onDrop($event, d)"
        >
          <div
            class="pointer-events-none flex items-center justify-between px-0.5 font-mono text-[12px]"
            :class="inMonth(d) ? 'text-ink-muted' : 'text-ink-dim opacity-60'"
          >
            <b
              class="font-medium"
              :class="d === today ? 'rounded-xs bg-accent px-1.25 text-on-accent' : ''"
            >{{ dayNo(d) }}</b>
            <span
              v-if="dayNo(d) === 1"
              class="text-[10.5px] text-ink-dim"
            >{{ MONTHS[Number(d.slice(5, 7)) - 1]!.slice(0, 3) }}</span>
          </div>
          <button
            v-if="blockOf.get(d)"
            type="button"
            class="bg-[repeating-linear-gradient(135deg,rgba(185,28,28,0.10)_0_6px,rgba(185,28,28,0.04)_6px_12px)] flex flex-col gap-0.5 rounded-sm border border-danger-line px-1.75 py-1.25 text-left font-sans text-[12px] text-danger-text"
            :class="canBlock ? 'cursor-pointer' : 'cursor-default'"
            :data-testid="`cal-block-${d}`"
            @click="emit('block', blockOf.get(d)!)"
          >
            <b class="font-semibold">⛔ {{ blockOf.get(d)!.label }}</b>
            <span v-if="blockOf.get(d)!.note">{{ blockOf.get(d)!.note }}</span>
          </button>
          <button
            v-for="it in byDay.get(d) ?? []"
            :key="it.key"
            type="button"
            class="flex w-full cursor-pointer flex-col gap-0.75 rounded-sm border border-l-3 border-line border-l-(--c) px-1.75 py-1.25 text-left font-sans text-ink hover:border-line-control"
            :class="[
              it.status === 'pending' ? 'border-dashed bg-transparent' : it.past ? 'bg-[color-mix(in_srgb,var(--c)_10%,var(--bg))]' : 'bg-bg',
              (it.status === 'cancelled' || it.status === 'rejected' || it.mission?.status === 'cancelled') && !it.past ? 'opacity-60' : '',
              it.can.move ? 'cursor-grab' : '',
            ]"
            :style="evStyle(it)"
            :draggable="it.can.move"
            :title="it.title"
            :data-testid="`cal-ev-${it.key}`"
            @dragstart="onDragStart($event, it)"
            @dragend="dragKey = null; over = null"
            @click="emit('open', it)"
          >
            <span
              class="line-clamp-2 text-[12.5px] leading-tight font-semibold"
              :class="[it.masked ? 'text-ink-muted' : '', it.status === 'cancelled' && !it.past ? 'line-through' : '']"
            >{{ it.title }}</span>
            <span class="truncate text-[11.5px] text-ink-muted">{{ it.start }}–{{ it.end }}<template v-if="!it.masked"> · {{ it.map }}<template v-if="it.zeus"> · {{ it.zeus.name }}</template></template></span>
            <span><EuChip
              size="s"
              :variant="statusOf(it, today).variant"
            >{{ statusOf(it, today).text }}</EuChip></span>
          </button>
          <div
            v-for="g in ghosts.get(d) ?? []"
            :key="`g${g.key}`"
            class="flex flex-col gap-0.5 rounded-sm border border-l-3 border-dashed border-line border-l-(--c) px-1.75 py-1.25 opacity-60"
            :style="{ '--c': typeColor(g.type) }"
          >
            <span class="text-[12.5px] font-semibold">{{ g.title }}</span>
            <span class="text-[11.5px] text-ink-muted">{{ g.change?.kind === 'move' ? `${g.change.start}–${g.change.end}` : '' }} · Verschiebung hierher beantragt</span>
          </div>
          <span
            v-if="d === until"
            class="self-start rounded-xs border border-dashed border-gold-line px-1.25 py-0.5 font-mono text-[10px] tracking-[0.06em] text-gold-text uppercase"
          >Vorplanung bis hier</span>
          <span
            v-if="hidden[d]"
            class="text-[12px] text-ink-dim"
            title="Durch den Filter ausgeblendet"
          >{{ hidden[d] }} ausgeblendet</span>
          <button
            v-if="canAdd && plannable(d)"
            type="button"
            class="mx-auto mt-auto cursor-pointer rounded-sm border border-dashed border-[rgba(141,184,232,0.5)] bg-transparent px-2 py-1 text-[12.5px] text-accent-text opacity-0 group-hover:opacity-100 focus:opacity-100"
            :data-testid="`cal-add-${d}`"
            @click="emit('add', d)"
          >
            + vorplanen
          </button>
        </div>
      </template>
    </div>
    <div class="mt-3 flex flex-wrap gap-x-4 gap-y-2.5 text-[12px] text-ink-muted">
      <span class="inline-flex items-center gap-1.5"><i class="inline-block h-2.5 w-3.5 rounded-xs border border-l-3 border-line-control border-l-accent bg-bg" />Genehmigt</span>
      <span class="inline-flex items-center gap-1.5"><i class="inline-block h-2.5 w-3.5 rounded-xs border border-l-3 border-dashed border-line-control border-l-accent" />Beantragt</span>
      <span class="inline-flex items-center gap-1.5"><i class="bg-[repeating-linear-gradient(135deg,rgba(185,28,28,0.10)_0_6px,rgba(185,28,28,0.04)_6px_12px)] inline-block h-2.5 w-3.5 rounded-xs border border-danger-line" />Sperrtag</span>
      <span class="inline-flex items-center gap-1.5"><i class="bg-[repeating-linear-gradient(135deg,transparent_0_7px,rgba(255,255,255,0.035)_7px_14px)] inline-block h-2.5 w-3.5 rounded-xs border border-line-control" />nach der Freigabegrenze</span>
      <span class="inline-flex items-center gap-1.5"><i class="inline-block h-2.5 w-3.5 rounded-xs bg-ok-text" />Durchgeführt</span>
      <span class="inline-flex items-center gap-1.5"><i class="inline-block h-2.5 w-3.5 rounded-xs bg-danger-text" />Nicht durchgeführt / abgebrochen</span>
      <span class="inline-flex items-center gap-1.5"><i class="inline-block h-2.5 w-3.5 rounded-xs bg-accent-text" />Geplant, nie Mission geworden</span>
    </div>
  </div>
</template>
