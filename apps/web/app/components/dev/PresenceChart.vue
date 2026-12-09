<script setup lang="ts">
/*
 * 11 Im Portal › Verlauf: Personen im Portal je Viertelstunde der letzten 24 h als Fläche, dazu gestrichelt der Schnitt
 * derselben Uhrzeit an den sieben Tagen davor. Zeichnet in echter Pixelgröße (ResizeObserver), Achse in Berliner Zeit.
 */
import { fmtSlotTime } from '~/utils/format'

const props = defineProps<{ points: { at: string, present: number, avg: number | null }[] }>()
const box = ref<HTMLDivElement | null>(null)
const W = ref(480)
const H = 150
let ro: ResizeObserver | null = null
onMounted(() => {
  ro = new ResizeObserver(() => (W.value = box.value?.clientWidth || 480))
  if (box.value) ro.observe(box.value)
})
onBeforeUnmount(() => ro?.disconnect())

const pad = { l: 26, r: 6, t: 10, b: 20 }
const max = computed(() => Math.max(4, ...props.points.map(p => Math.max(p.present, p.avg ?? 0))))
const x = (i: number) => pad.l + (i / Math.max(1, props.points.length - 1)) * (W.value - pad.l - pad.r)
const y = (v: number) => H - pad.b - (v / max.value) * (H - pad.t - pad.b)
const line = computed(() => props.points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.present).toFixed(1)}`).join(' '))
const area = computed(() => props.points.length ? `${line.value} L${x(props.points.length - 1).toFixed(1)} ${H - pad.b} L${x(0).toFixed(1)} ${H - pad.b} Z` : '')
const avg = computed(() => {
  let d = ''
  props.points.forEach((p, i) => {
    if (p.avg == null) return
    d += `${d && props.points[i - 1]?.avg != null ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.avg).toFixed(1)} `
  })
  return d
})
/* Achse: alle sechs Stunden eine Beschriftung, auf schmalen Karten nur Anfang und Ende */
const ticks = computed(() => {
  const step = W.value < 360 ? props.points.length - 1 : 24
  const out: { x: number, label: string }[] = []
  for (let i = 0; i < props.points.length; i += Math.max(1, step)) out.push({ x: x(i), label: fmtSlotTime(props.points[i]!.at) })
  return out
})
const yTicks = computed(() => [0, Math.round(max.value / 2), max.value])
</script>

<template>
  <div
    ref="box"
    class="relative h-[150px] w-full"
  >
    <svg
      :width="W"
      :height="H"
      role="img"
      aria-label="Personen im Portal in den letzten 24 Stunden"
      class="block"
    >
      <line
        v-for="v in yTicks"
        :key="`y${v}`"
        :x1="pad.l"
        :x2="W - pad.r"
        :y1="y(v)"
        :y2="y(v)"
        stroke="var(--line)"
      />
      <text
        v-for="v in yTicks"
        :key="`t${v}`"
        :x="pad.l - 6"
        :y="y(v) + 3"
        text-anchor="end"
        font-size="10"
        fill="var(--ink-dim)"
        font-family="var(--font-mono)"
      >{{ v }}</text>
      <path
        :d="area"
        fill="var(--accent-soft)"
      />
      <path
        :d="avg"
        fill="none"
        stroke="var(--ink-dim)"
        stroke-width="1.5"
        stroke-dasharray="4 4"
      />
      <path
        :d="line"
        fill="none"
        stroke="var(--accent)"
        stroke-width="2"
      />
      <text
        v-for="t in ticks"
        :key="t.x"
        :x="t.x"
        :y="H - 5"
        text-anchor="middle"
        font-size="10"
        fill="var(--ink-dim)"
        font-family="var(--font-mono)"
      >{{ t.label }}</text>
    </svg>
  </div>
</template>
