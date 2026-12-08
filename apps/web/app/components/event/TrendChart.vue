<script setup lang="ts">
/*
 * Verlauf einer AAR-Frage über Events (AAR-Statistik): eine Linie in Akzentfarbe, ein Punkt je Event, gleichmäßig
 * nebeneinander (Events sind keine gleichmäßige Zeitreihe). Hover oder Fokus zeigt Event, Datum, Wert und Anzahl;
 * die Tabelle darunter enthält dieselben Werte für Screenreader und zum Nachlesen.
 */
export interface TrendChartPoint { operationId: number, title: string, date: string, value: number, n: number }
const props = defineProps<{ points: TrendChartPoint[], unit: '/5' | '%', label: string, testid?: string }>()

const H = 150
const PAD = { top: 12, right: 14, bottom: 22, left: 30 }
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

const domain = computed<[number, number]>(() => (props.unit === '/5' ? [1, 5] : [0, 100]))
const ticks = computed(() => (props.unit === '/5' ? [1, 2, 3, 4, 5] : [0, 50, 100]))
const innerW = computed(() => width.value - PAD.left - PAD.right)
const innerH = H - PAD.top - PAD.bottom
const x = (i: number) => PAD.left + (props.points.length <= 1 ? innerW.value / 2 : (i / (props.points.length - 1)) * innerW.value)
const y = (v: number) => {
  const [lo, hi] = domain.value
  return PAD.top + innerH - ((Math.min(hi, Math.max(lo, v)) - lo) / (hi - lo)) * innerH
}
const path = computed(() => props.points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(' '))

const fmt = (n: number) => n.toFixed(1).replace('.', ',').replace(/,0$/, '')
const fmtDate = (d: string) => `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(2, 4)}`
const unitText = computed(() => (props.unit === '/5' ? ' / 5' : ' %'))

/* Hover: nächster Punkt zur Mausposition */
const active = ref<number | null>(null)
function onMove(ev: PointerEvent) {
  if (!props.points.length) return
  const r = (ev.currentTarget as SVGElement).getBoundingClientRect()
  const px = ev.clientX - r.left
  let best = 0
  for (let i = 1; i < props.points.length; i++) if (Math.abs(x(i) - px) < Math.abs(x(best) - px)) best = i
  active.value = best
}
const tip = computed(() => {
  if (active.value == null) return null
  const p = props.points[active.value]
  if (!p) return null
  const left = x(active.value)
  return { p, left, top: y(p.value), alignRight: left > width.value * 0.6 }
})
/* Beschriftung der x-Achse: erstes und letztes Event */
const xLabels = computed(() => {
  const n = props.points.length
  if (!n) return []
  const first = { x: x(0), text: fmtDate(props.points[0]!.date), anchor: n === 1 ? 'middle' : 'start' }
  return n === 1 ? [first] : [first, { x: x(n - 1), text: fmtDate(props.points[n - 1]!.date), anchor: 'end' }]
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
      :aria-label="`Verlauf ${label}: ${points.length} Events`"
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
          :key="l.text + l.anchor"
          :x="l.x"
          :y="H - 4"
          :text-anchor="l.anchor"
          class="fill-ink-dim font-mono text-[10px]"
        >{{ l.text }}</text>
      </g>
      <line
        v-if="tip"
        :x1="tip.left"
        :x2="tip.left"
        :y1="PAD.top"
        :y2="PAD.top + innerH"
        class="stroke-line-strong"
        stroke-width="1"
      />
      <path
        v-if="points.length > 1"
        :d="path"
        fill="none"
        class="stroke-accent"
        stroke-width="2"
        stroke-linejoin="round"
        stroke-linecap="round"
      />
      <circle
        v-for="(p, i) in points"
        :key="p.operationId"
        :cx="x(i)"
        :cy="y(p.value)"
        :r="active === i ? 5 : points.length > 40 ? 2.5 : 4"
        class="fill-accent stroke-surface-100"
        stroke-width="2"
      />
    </svg>
    <div
      v-if="tip"
      class="pointer-events-none absolute z-10 w-max max-w-60 rounded-md border border-line-strong bg-surface-300 px-2.5 py-1.5 text-[12px] shadow-lg"
      :style="{ left: `${tip.left}px`, top: `${Math.max(0, tip.top - 64)}px`, transform: tip.alignRight ? 'translateX(calc(-100% - 10px))' : 'translateX(10px)' }"
      data-testid="trend-tip"
    >
      <div class="truncate font-semibold text-ink">
        {{ tip.p.title }}
      </div>
      <div class="font-mono text-ink-muted">
        {{ fmtDate(tip.p.date) }} · <span class="text-ink">{{ fmt(tip.p.value) }}{{ unitText }}</span> · {{ tip.p.n }} Antw.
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
              DATUM
            </th>
            <th class="py-1 font-medium">
              EVENT
            </th>
            <th class="py-1 text-right font-medium">
              WERT
            </th>
            <th class="py-1 text-right font-medium">
              ANTW.
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="p in [...points].reverse()"
            :key="p.operationId"
            class="border-t border-line"
          >
            <td class="py-1 pr-2 font-mono">
              {{ fmtDate(p.date) }}
            </td>
            <td class="py-1 pr-2">
              <NuxtLink
                :to="`/portal/einsaetze/${p.operationId}`"
                class="text-ink no-underline hover:underline"
              >
                {{ p.title }}
              </NuxtLink>
            </td>
            <td class="py-1 text-right font-mono text-ink">
              {{ fmt(p.value) }}{{ unitText }}
            </td>
            <td class="py-1 text-right font-mono">
              {{ p.n }}
            </td>
          </tr>
        </tbody>
      </table>
    </details>
  </div>
</template>
