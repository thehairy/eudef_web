<script setup lang="ts">
/*
 * Missionsdauer je Monat (02.2 Statistik): ein Balken je Kalendermonat mit dem Ø der Einsätze darin, gestrichelte
 * Linie für den Ø über den ganzen Zeitraum. Monate ohne Einsatz bleiben als Lücke stehen. Hover oder Fokus zeigt
 * Monat, Ø und Anzahl; die Tabelle darunter enthält dieselben Werte für Screenreader und zum Nachlesen.
 */
export interface DurationMonth { month: string, avg: number | null, n: number }
const props = defineProps<{ months: DurationMonth[], avg: number | null, testid?: string }>()

const H = 170
const PAD = { top: 14, right: 14, bottom: 22, left: 30 }
const box = ref<HTMLElement | null>(null)
const width = ref(480)
let ro: ResizeObserver | null = null
onMounted(() => {
  if (!box.value) return
  width.value = box.value.clientWidth || 480
  ro = new ResizeObserver(([e]) => (width.value = Math.max(200, Math.round(e!.contentRect.width))))
  ro.observe(box.value)
})
onBeforeUnmount(() => ro?.disconnect())

const MONTHS = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez']
const monthText = (m: string, long = false) => `${MONTHS[Number(m.slice(5, 7)) - 1]} ${long ? m.slice(0, 4) : `’${m.slice(2, 4)}`}`
const fmt = (n: number) => n.toFixed(1).replace('.', ',').replace(/,0$/, '')

/* y-Achse in ganzen Stunden, mindestens bis 4 h, Teilstriche je 1 oder 2 h */
const top = computed(() => Math.max(4, Math.ceil(Math.max(...props.months.map(m => m.avg ?? 0), props.avg ?? 0))))
const ticks = computed(() => {
  const step = top.value > 8 ? 2 : 1
  return Array.from({ length: Math.floor(top.value / step) + 1 }, (_, i) => i * step)
})
const innerW = computed(() => width.value - PAD.left - PAD.right)
const innerH = H - PAD.top - PAD.bottom
const slot = computed(() => innerW.value / Math.max(1, props.months.length))
/* Schmale Balken (höchstens 28 px) mit mindestens 2 px Abstand */
const barW = computed(() => Math.max(3, Math.min(28, slot.value * 0.62, slot.value - 2)))
const cx = (i: number) => PAD.left + slot.value * (i + 0.5)
const y = (v: number) => PAD.top + innerH - (Math.min(top.value, Math.max(0, v)) / top.value) * innerH

/** Balken mit 4 px gerundetem Kopf, unten gerade auf der Grundlinie */
function bar(i: number, v: number) {
  const w = barW.value
  const x0 = cx(i) - w / 2
  const y0 = y(v)
  const base = PAD.top + innerH
  const r = Math.min(4, w / 2, base - y0)
  return `M${x0},${base} V${y0 + r} Q${x0},${y0} ${x0 + r},${y0} H${x0 + w - r} Q${x0 + w},${y0} ${x0 + w},${y0 + r} V${base} Z`
}

const active = ref<number | null>(null)
function onMove(ev: PointerEvent) {
  if (!props.months.length) return
  const r = (ev.currentTarget as SVGElement).getBoundingClientRect()
  const i = Math.floor((ev.clientX - r.left - PAD.left) / slot.value)
  active.value = Math.min(props.months.length - 1, Math.max(0, i))
}
const tip = computed(() => {
  if (active.value == null) return null
  const m = props.months[active.value]
  if (!m) return null
  const left = cx(active.value)
  return { m, left, top: m.avg == null ? PAD.top + innerH - 20 : y(m.avg), alignRight: left > width.value * 0.6 }
})
/* Beschriftung der x-Achse: höchstens etwa 8 Monate, erster und letzter immer */
const xLabels = computed(() => {
  const n = props.months.length
  const every = Math.max(1, Math.ceil(n / 8))
  return props.months.map((m, i) => ({ i, text: monthText(m.month) })).filter(l => l.i % every === 0 || l.i === n - 1)
    .filter((l, k, all) => !(k === all.length - 2 && all[k + 1]!.i - l.i < every))
})
</script>

<template>
  <div
    ref="box"
    class="relative"
    :data-testid="testid"
  >
    <svg
      :width="width"
      :height="H"
      :viewBox="`0 0 ${width} ${H}`"
      role="img"
      :aria-label="`Missionsdauer je Monat: ${months.length} Monate${avg != null ? `, Ø ${fmt(avg)} Stunden` : ''}`"
      class="block touch-pan-y"
      @pointermove="onMove"
      @pointerdown="onMove"
      @pointerleave="active = null"
    >
      <g>
        <template
          v-for="t in ticks"
          :key="t"
        >
          <line
            :x1="PAD.left"
            :x2="width - PAD.right"
            :y1="y(t)"
            :y2="y(t)"
            class="stroke-line"
            stroke-width="1"
          />
          <text
            :x="PAD.left - 8"
            :y="y(t) + 4"
            text-anchor="end"
            class="fill-ink-dim font-mono text-[10px]"
          >{{ t }}</text>
        </template>
        <text
          v-for="l in xLabels"
          :key="l.i"
          :x="cx(l.i)"
          :y="H - 4"
          text-anchor="middle"
          class="fill-ink-dim font-mono text-[10px]"
        >{{ l.text }}</text>
      </g>
      <rect
        v-if="tip"
        :x="tip.left - slot / 2"
        :y="PAD.top"
        :width="slot"
        :height="innerH"
        class="fill-surface-300"
        opacity="0.5"
      />
      <template
        v-for="(m, i) in months"
        :key="m.month"
      >
        <path
          v-if="m.avg != null"
          :d="bar(i, m.avg)"
          class="fill-accent"
          :opacity="active == null || active === i ? 1 : 0.55"
          data-testid="duration-bar"
        />
      </template>
      <g v-if="avg != null">
        <line
          :x1="PAD.left"
          :x2="width - PAD.right"
          :y1="y(avg)"
          :y2="y(avg)"
          class="stroke-ink-muted"
          stroke-width="1.5"
          stroke-dasharray="5 4"
        />
        <text
          :x="width - PAD.right"
          :y="y(avg) - 5"
          text-anchor="end"
          class="fill-ink-muted font-mono text-[10px]"
        >Ø {{ fmt(avg) }} h</text>
      </g>
    </svg>
    <div
      v-if="tip"
      class="pointer-events-none absolute z-10 w-max max-w-60 rounded-md border border-line-strong bg-surface-300 px-2.5 py-1.5 text-[12px] shadow-lg"
      :style="{ left: `${tip.left}px`, top: `${Math.max(0, tip.top - 56)}px`, transform: tip.alignRight ? 'translateX(calc(-100% - 14px))' : 'translateX(14px)' }"
      data-testid="duration-tip"
    >
      <div class="font-semibold text-ink">
        {{ monthText(tip.m.month, true) }}
      </div>
      <div class="font-mono text-ink-muted">
        <template v-if="tip.m.avg != null">
          Ø <span class="text-ink">{{ fmt(tip.m.avg) }} h</span> · {{ tip.m.n }} {{ tip.m.n === 1 ? 'Einsatz' : 'Einsätze' }}
        </template>
        <template v-else>
          kein Einsatz
        </template>
      </div>
    </div>
    <details class="mt-1 text-[12px] text-ink-muted">
      <summary class="cursor-pointer select-none">
        Als Tabelle
      </summary>
      <table class="mt-1 w-full border-collapse">
        <thead>
          <tr class="text-left font-mono text-[10px] text-ink-dim">
            <th class="py-1 font-medium">
              MONAT
            </th>
            <th class="py-1 text-right font-medium">
              Ø DAUER
            </th>
            <th class="py-1 text-right font-medium">
              EINSÄTZE
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="m in [...months].reverse()"
            :key="m.month"
            class="border-t border-line"
          >
            <td class="py-1 pr-2">
              {{ monthText(m.month, true) }}
            </td>
            <td class="py-1 text-right font-mono text-ink">
              {{ m.avg == null ? '–' : `${fmt(m.avg)} h` }}
            </td>
            <td class="py-1 text-right font-mono">
              {{ m.n }}
            </td>
          </tr>
        </tbody>
      </table>
    </details>
  </div>
</template>
