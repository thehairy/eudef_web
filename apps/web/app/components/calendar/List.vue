<script setup lang="ts">
/*
 * 02.3 Kalender, Liste wie das bisherige Blatt „Missionsvorplanung“ (Wunsch thehairy 13.12.2026): KW als Spalte,
 * eine Zeile je Termin, Sperrtage, freie Freitage/Samstage bis zur Freigabegrenze. Vergangenes farbig, Trenner „Heute“.
 */
import type { CalBlock, CalItem } from '~/utils/mission-calendar'
import { addDaysIso, kwOf, PAST_COLOR, statusOf, typeColor, typeLabel } from '~/utils/mission-calendar'
import { WEEKDAYS_SHORT } from '@eudef/domain'

const props = defineProps<{
  items: CalItem[]
  hidden: Record<string, number>
  blocks: CalBlock[]
  today: string
  until: string
  canAdd: boolean
}>()
const emit = defineEmits<{ open: [item: CalItem], add: [day: string] }>()

type Row
  = | { kind: 'now', key: string }
    | { kind: 'block', key: string, day: string, block: CalBlock }
    | { kind: 'item', key: string, day: string, item: CalItem }
    | { kind: 'free', key: string, day: string }

const rows = computed<Row[]>(() => {
  const byDay = new Map<string, CalItem[]>()
  for (const i of props.items) byDay.set(i.day, [...(byDay.get(i.day) ?? []), i])
  const blocks = new Map(props.blocks.map(b => [b.day, b]))
  const first = props.items.reduce((m, i) => (i.day < m ? i.day : m), props.today)
  const last = [props.until, ...props.items.map(i => i.day), ...props.blocks.map(b => b.day)].reduce((m, d) => (d > m ? d : m), props.until)
  const out: Row[] = []
  let nowDone = false
  for (let d = first; d <= last; d = addDaysIso(d, 1)) {
    const its = (byDay.get(d) ?? []).sort((a, b) => a.start.localeCompare(b.start))
    const blk = blocks.get(d)
    const wd = new Date(`${d}T00:00:00Z`).getUTCDay()
    const free = d >= props.today && d <= props.until && !its.length && !blk && !props.hidden[d] && (wd === 5 || wd === 6)
    if (!nowDone && d >= props.today && (its.length || blk || free)) {
      out.push({ kind: 'now', key: 'now' })
      nowDone = true
    }
    if (blk) out.push({ kind: 'block', key: `b${blk.id}`, day: d, block: blk })
    for (const i of its) out.push({ kind: 'item', key: i.key, day: d, item: i })
    if (free) out.push({ kind: 'free', key: `f${d}`, day: d })
  }
  return out
})

const wdOf = (d: string) => WEEKDAYS_SHORT[new Date(`${d}T00:00:00Z`).getUTCDay()]!.toUpperCase()
const dateOf = (d: string) => `${d.slice(8)}.${d.slice(5, 7)}.${d.slice(0, 4)}`
const kw = (d: string) => `KW ${String(kwOf(d)).padStart(2, '0')}`
const color = (i: CalItem) => (i.past ? PAST_COLOR[i.past] : typeColor(i.type))

const scroller = ref<HTMLElement | null>(null)
onMounted(() => {
  const now = scroller.value?.querySelector<HTMLElement>('[data-row="now"]')
  if (now && scroller.value) scroller.value.scrollTop = now.offsetTop - 40
})
</script>

<template>
  <div
    ref="scroller"
    class="max-h-[78vh] overflow-auto rounded-md border border-line bg-surface-200"
    data-testid="cal-list"
  >
    <table class="w-full border-collapse text-[13px]">
      <thead class="sticky top-0 z-1">
        <tr>
          <th
            v-for="h in ['KW', 'Missionstyp/Idee', 'Zeus/Missionsbauer', 'Tag', 'Datum', 'Zeit', 'Kommentar', 'Ausrüstung', 'Karte', 'Status']"
            :key="h"
            class="border-b border-line bg-surface-100 px-2.5 py-2.5 text-left font-mono text-[10.5px] font-medium tracking-[0.1em] whitespace-nowrap text-ink-dim uppercase"
          >
            {{ h }}
          </th>
        </tr>
      </thead>
      <tbody>
        <template
          v-for="r in rows"
          :key="r.key"
        >
          <tr
            v-if="r.kind === 'now'"
            data-row="now"
          >
            <td
              colspan="10"
              class="border-b border-line bg-surface-100 px-2.5 py-1.25 font-mono text-[11px] text-ink-dim"
            >
              Heute · {{ today.slice(8) }}.{{ today.slice(5, 7) }}.{{ today.slice(0, 4) }} – darüber Vergangenes
            </td>
          </tr>
          <tr
            v-else-if="r.kind === 'block'"
            :data-testid="`cal-row-block-${r.day}`"
          >
            <td class="border-b border-line px-2.5 py-2.25 align-top font-mono whitespace-nowrap">
              {{ kw(r.day) }}
            </td>
            <td
              colspan="2"
              class="border-b border-line px-2.5 py-2.25 align-top text-danger-text"
            >
              <b>{{ r.block.label }}</b> <EuChip
                size="s"
                variant="danger"
              >
                Sperrtag
              </EuChip>
            </td>
            <td class="border-b border-line px-2.5 py-2.25 align-top font-mono">
              {{ wdOf(r.day) }}
            </td>
            <td class="border-b border-line px-2.5 py-2.25 align-top font-mono">
              {{ dateOf(r.day) }}
            </td>
            <td class="border-b border-line px-2.5 py-2.25 align-top font-mono text-ink-dim">
              ganzer Tag
            </td>
            <td
              colspan="4"
              class="border-b border-line px-2.5 py-2.25 align-top text-ink-muted"
            >
              {{ r.block.note }}
            </td>
          </tr>
          <tr
            v-else-if="r.kind === 'item'"
            class="cursor-pointer hover:[&>td]:bg-surface-300"
            :style="{ '--c': color(r.item) }"
            :data-testid="`cal-row-${r.item.key}`"
            @click="emit('open', r.item)"
          >
            <td
              class="border-b border-l-3 border-line border-l-(--c) px-2.5 py-2.25 align-top font-mono whitespace-nowrap"
              :class="r.item.past ? 'bg-[color-mix(in_srgb,var(--c)_10%,transparent)]' : ''"
            >
              {{ kw(r.day) }}
            </td>
            <template v-if="r.item.masked">
              <td
                colspan="2"
                class="border-b border-line px-2.5 py-2.25 align-top text-ink-muted"
              >
                Angefragt (noch nicht genehmigt)
              </td>
            </template>
            <template v-else>
              <td
                class="border-b border-line px-2.5 py-2.25 align-top"
                :class="r.item.past ? 'text-(--c)' : ''"
              >
                <b :class="r.item.status === 'cancelled' && !r.item.past ? 'line-through' : ''">{{ r.item.title }}</b>
                <span
                  v-if="r.item.type !== 'main_event'"
                  class="text-[12px] text-ink-dim"
                > · {{ typeLabel(r.item.type) }}</span>
              </td>
              <td class="border-b border-line px-2.5 py-2.25 align-top">
                {{ r.item.zeus?.name ?? '—' }}<span
                  v-if="r.item.builder && r.item.builder.id !== r.item.zeus?.id"
                  class="text-ink-muted"
                >, {{ r.item.builder.name }}</span>
              </td>
            </template>
            <td class="border-b border-line px-2.5 py-2.25 align-top font-mono">
              {{ wdOf(r.day) }}
            </td>
            <td class="border-b border-line px-2.5 py-2.25 align-top font-mono whitespace-nowrap">
              {{ dateOf(r.day) }}
            </td>
            <td class="border-b border-line px-2.5 py-2.25 align-top font-mono whitespace-nowrap">
              {{ r.item.start }}–{{ r.item.end }}
            </td>
            <td class="border-b border-line px-2.5 py-2.25 align-top text-ink-muted">
              {{ r.item.comment }}
            </td>
            <td class="border-b border-line px-2.5 py-2.25 align-top">
              {{ r.item.loadout }}
            </td>
            <td class="border-b border-line px-2.5 py-2.25 align-top">
              {{ r.item.map }}
            </td>
            <td class="border-b border-line px-2.5 py-2.25 align-top">
              <EuChip
                size="s"
                :variant="statusOf(r.item, today).variant"
              >
                {{ statusOf(r.item, today).text }}
              </EuChip>
            </td>
          </tr>
          <tr
            v-else
            :class="canAdd ? 'cursor-pointer hover:[&>td]:bg-surface-300' : ''"
            :data-testid="`cal-row-free-${r.day}`"
            @click="canAdd && emit('add', r.day)"
          >
            <td class="border-b border-line px-2.5 py-2.25 align-top font-mono whitespace-nowrap text-ink-dim">
              {{ kw(r.day) }}
            </td>
            <td
              colspan="2"
              class="border-b border-line px-2.5 py-2.25 align-top text-ink-dim"
            >
              frei<span
                v-if="canAdd"
                class="text-accent-text"
              > · + vorplanen</span>
            </td>
            <td class="border-b border-line px-2.5 py-2.25 align-top font-mono text-ink-dim">
              {{ wdOf(r.day) }}
            </td>
            <td class="border-b border-line px-2.5 py-2.25 align-top font-mono text-ink-dim">
              {{ dateOf(r.day) }}
            </td>
            <td
              colspan="5"
              class="border-b border-line"
            />
          </tr>
        </template>
      </tbody>
    </table>
  </div>
</template>
