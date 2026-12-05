<script setup lang="ts">
/**
 * Gruppenkarte der Slotliste (Demo: Team-Karte): farbige Kopflinie je Bereich (Führung, Infanterie, Unterstützung),
 * Seite, „bei Bedarf“, Belegung mit Balken, Kommentar, Abschnitte Gruppenführung / Trupps, Slot-Kacheln.
 */
import { squadLabel } from '@eudef/domain'
import type { SlotTileData } from '~/components/eu/SlotTile.vue'

export interface GroupCardData {
  key: string
  name: string
  side: string
  sideColor: string
  mode: 'on' | 'on_demand' | 'off'
  isOpen: boolean
  note: string
  category: 'lead' | 'inf' | 'sup'
  squads: { key: string, name: string, note: string }[]
  filled: number
  total: number
  takeable: number
  slots: (SlotTileData & { squadKey: string })[]
}

const props = defineProps<{ group: GroupCardData, list?: boolean, busy?: boolean, canOpen?: boolean }>()
const emit = defineEmits<{ join: [key: string, dlc: boolean], take: [key: string, dlc: boolean], leave: [], open: [open: boolean] }>()

const COLORS = { lead: '#E8C468', sup: '#9AA3B2', inf: 'var(--accent)' }
const top = computed(() => COLORS[props.group.category])
const pct = computed(() => (props.group.total ? Math.round(props.group.filled / props.group.total * 100) : 0))
const sections = computed(() => {
  const g = props.group
  const hasSquads = g.squads.length > 0 || g.slots.some(s => s.squadKey)
  const out: { key: string, label: string, note: string, slots: typeof g.slots }[] = []
  const add = (key: string, label: string, note = '') => {
    const slots = g.slots.filter(s => s.squadKey === key)
    if (slots.length) out.push({ key, label: hasSquads ? label : '', note, slots })
  }
  add('L', 'Gruppenführung')
  for (const q of g.squads) add(q.key, squadLabel(g, q.key), q.note)
  const known = new Set(['L', ...g.squads.map(q => q.key)])
  const rest = g.slots.filter(s => !known.has(s.squadKey))
  if (rest.length) out.push({ key: '_', label: hasSquads ? 'Weitere' : '', note: '', slots: rest })
  return out
})
const onDemand = computed(() => props.group.mode === 'on_demand')
</script>

<template>
  <section
    class="rounded-md border border-t-[3px] border-line bg-surface-200 p-4"
    :class="onDemand && !group.isOpen ? 'opacity-85' : ''"
    :style="{ borderTopColor: top }"
    :data-testid="`group-${group.key}`"
  >
    <header class="mb-1 flex flex-wrap items-center justify-between gap-2">
      <h4 class="m-0 font-display text-[19px] font-bold uppercase leading-tight">
        {{ group.name }}
      </h4>
      <span class="flex items-center gap-1.5">
        <span
          v-if="group.side"
          class="rounded-xs border px-1.5 py-px font-mono text-[10px] tracking-[0.06em]"
          :style="{ color: group.sideColor, borderColor: group.sideColor }"
        >{{ group.side }}</span>
        <EuChip
          v-if="onDemand"
          size="s"
          :variant="group.isOpen ? 'ok' : 'muted'"
        >{{ group.isOpen ? 'Freigegeben' : 'Bei Bedarf' }}</EuChip>
        <EuChip
          v-if="group.takeable"
          size="s"
          variant="ok"
        >{{ group.takeable }} übernehmbar</EuChip>
        <span class="font-mono text-[12px] text-ink-soft">{{ group.filled }} / {{ group.total }}</span>
      </span>
    </header>
    <div class="mb-3 h-0.5 w-14 bg-surface-300">
      <div
        class="h-full"
        :style="{ width: `${pct}%`, background: top }"
      />
    </div>
    <p
      v-if="group.note"
      class="m-0 mb-3 flex gap-1.5 text-[13px] text-ink-soft"
    >
      <span aria-hidden="true">💬</span>{{ group.note }}
    </p>
    <EuButton
      v-if="canOpen && onDemand"
      size="s"
      :variant="group.isOpen ? 'secondary' : 'accent'"
      class="mb-3"
      :disabled="busy"
      @click="emit('open', !group.isOpen)"
    >
      {{ group.isOpen ? 'Wieder schließen' : 'Gruppe freigeben' }}
    </EuButton>
    <div
      v-for="sec in sections"
      :key="sec.key"
      class="mb-3 last:mb-0"
    >
      <EuLabel
        v-if="sec.label"
        as="p"
        class="m-0 mb-2"
      >
        {{ sec.label.toUpperCase() }}
      </EuLabel>
      <p
        v-if="sec.note"
        class="m-0 mb-2 text-[12px] text-ink-soft"
      >
        💬 {{ sec.note }}
      </p>
      <ul
        class="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-2 p-0"
        :class="list ? 'slt-l' : ''"
      >
        <li
          v-for="s in sec.slots"
          :key="s.key"
        >
          <EuSlotTile
            :tile="s"
            :busy="busy"
            @join="(d: boolean) => emit('join', s.key, d)"
            @take="(d: boolean) => emit('take', s.key, d)"
            @leave="emit('leave')"
          />
        </li>
      </ul>
    </div>
  </section>
</template>
