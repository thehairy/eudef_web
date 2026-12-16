<script setup lang="ts">
/*
 * Hintergrund der Landingpage beim Scrollen (Editor › Landingpage › Hintergrund).
 * Öffentlich als feste Ebene hinter der ganzen Seite; in der Editor-Vorschau (`scroller` gesetzt) klebt sie oben im
 * Vorschaufenster und folgt dessen Scrollen. Bewegung entfällt bei „reduzierter Bewegung“; Optik in landing-fx.css.
 */
import type { LandingBackground } from '@eudef/domain'
import { drawStars, makeStars, ORB_POSITIONS, sectionLabel, type Star, topoImage } from '~/utils/landing-fx'

const props = defineProps<{ bg: LandingBackground, scroller?: HTMLElement | null }>()

const layer = ref<HTMLElement | null>(null)
const map = ref<HTMLElement | null>(null)
const canvas = ref<HTMLCanvasElement | null>(null)
const orbs = ref<HTMLElement[]>([])
const tag = reactive({ nr: '00', title: 'START', grid: '' })
const fx = computed(() => props.bg.fx)
const contained = computed(() => props.scroller !== undefined)

let reduce = false
let stars: Star[] = []
let raf = 0
let scrollRaf = 0

/* Scrollstand der Seite oder des Vorschaufensters */
function view() {
  const s = props.scroller
  if (s) return { top: s.scrollTop, max: s.scrollHeight - s.clientHeight, h: s.clientHeight, y0: s.getBoundingClientRect().top }
  return { top: window.scrollY, max: document.documentElement.scrollHeight - window.innerHeight, h: window.innerHeight, y0: 0 }
}
function sections(): Element[] {
  const root = layer.value?.closest('[data-landing-root]')
  return root ? [...root.querySelectorAll('[data-testid="landing-hero"], [data-testid^="landing-block-"], footer')] : []
}
function currentSection(v: ReturnType<typeof view>): Element | null {
  const mid = v.y0 + v.h * 0.45
  let cur: Element | null = null
  for (const s of sections()) if (s.getBoundingClientRect().top < mid) cur = s
  return cur
}

function update() {
  scrollRaf = 0
  const el = layer.value
  if (!el || fx.value === 'none') return
  const v = view()
  const p = v.max > 0 ? Math.min(1, v.top / v.max) : 0
  if (fx.value === 'raster') el.style.setProperty('--lfx-py', reduce ? '0px' : `${-(v.top * 0.25) % 128}px`)
  if (fx.value === 'topo') {
    map.value?.style.setProperty('--lfx-py', reduce ? '0px' : `${-v.top * 0.12}px`)
    el.style.setProperty('--lfx-prog', `${(p * 100).toFixed(1)}%`)
    el.style.setProperty('--lfx-tag', `${Math.max(0, p * (v.h - 124) - 10)}px`)
    const cur = currentSection(v)
    if (cur) Object.assign(tag, sectionLabel(cur))
    tag.grid = `32U MA ${String(4810 + Math.round(v.top / 9)).slice(-4)} ${String(1760 + Math.round(v.top / 23)).slice(-4)}`
  }
  if (fx.value === 'licht') {
    const all = sections()
    const cur = currentSection(v)
    const i = Math.max(0, cur ? all.indexOf(cur) : 0)
    const pos = ORB_POSITIONS[Math.min(i, ORB_POSITIONS.length - 1)]!
    orbs.value.forEach((o, k) => {
      const [x, y] = pos[k]!
      o.style.left = `${x}%`
      o.style.top = `${y}%`
    })
  }
  if (fx.value === 'flagge') el.style.setProperty('--lfx-fs', reduce ? '1.05' : (1.05 + p * 0.18).toFixed(3))
  if (fx.value === 'sterne' && reduce) paintStars(0)
}
function onScroll() {
  if (!scrollRaf) scrollRaf = requestAnimationFrame(update)
}
function onPointer(e: PointerEvent) {
  const el = layer.value
  if (!el || fx.value !== 'raster' || reduce) return
  const r = el.getBoundingClientRect()
  el.style.setProperty('--lfx-mx', `${e.clientX - r.left}px`)
  el.style.setProperty('--lfx-my', `${e.clientY - r.top}px`)
}

/* Sternenfeld */
function sizeCanvas() {
  const c = canvas.value
  if (!c) return
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  c.width = c.clientWidth * dpr
  c.height = c.clientHeight * dpr
  c.getContext('2d')?.setTransform(dpr, 0, 0, dpr, 0, 0)
  stars = makeStars(c.clientWidth, c.clientHeight)
}
function paintStars(t: number) {
  const c = canvas.value
  const ctx = c?.getContext('2d')
  if (!c || !ctx) return
  const k = props.bg.k === 1 ? 0.6 : props.bg.k === 3 ? 1.6 : 1
  drawStars(ctx, stars, { w: c.clientWidth, h: c.clientHeight, scroll: view().top, t, k, move: !reduce })
}
function loop(t: number) {
  paintStars(t)
  raf = requestAnimationFrame(loop)
}
function stopLoop() {
  cancelAnimationFrame(raf)
  raf = 0
}
function startLoop() {
  stopLoop()
  if (fx.value !== 'sterne' || !isPageActive()) return
  if (reduce) paintStars(0)
  else raf = requestAnimationFrame(loop)
}
/* Sternenfeld nur, solange die Seite vorne ist (Tab sichtbar und Fenster fokussiert) */
function onVisibility() {
  if (!isPageActive()) stopLoop()
  else startLoop()
}
watch(usePageActive(), onVisibility)
function onResize() {
  if (fx.value === 'sterne') {
    sizeCanvas()
    startLoop()
  }
  onScroll()
}

async function setup() {
  await nextTick()
  if (fx.value === 'topo' && map.value) map.value.style.backgroundImage = `url(${topoImage()})`
  if (fx.value === 'sterne') sizeCanvas()
  startLoop()
  update()
}

let bound: HTMLElement | Window | null = null
function bindScroll() {
  bound?.removeEventListener('scroll', onScroll)
  bound = props.scroller ?? window
  bound.addEventListener('scroll', onScroll, { passive: true })
}

onMounted(() => {
  reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  bindScroll()
  window.addEventListener('resize', onResize, { passive: true })
  window.addEventListener('pointermove', onPointer, { passive: true })
  document.addEventListener('visibilitychange', onVisibility)
  setup()
})
onBeforeUnmount(() => {
  stopLoop()
  cancelAnimationFrame(scrollRaf)
  bound?.removeEventListener('scroll', onScroll)
  window.removeEventListener('resize', onResize)
  window.removeEventListener('pointermove', onPointer)
  document.removeEventListener('visibilitychange', onVisibility)
})
watch(() => props.scroller, bindScroll)
watch(fx, () => {
  stopLoop()
  setup()
})
watch(() => props.bg.k, () => {
  if (fx.value === 'sterne' && reduce) paintStars(0)
})
</script>

<template>
  <div
    v-if="fx !== 'none'"
    aria-hidden="true"
    class="pointer-events-none z-0"
    :class="contained ? 'sticky top-0 h-0' : 'fixed inset-0'"
    data-testid="landing-backdrop"
    :data-fx="fx"
  >
    <div
      ref="layer"
      class="lfx absolute inset-x-0 top-0 overflow-hidden"
      :class="contained ? 'h-[calc(100dvh-6rem)]' : 'h-full'"
      :data-k="bg.k"
    >
      <template v-if="fx === 'raster'">
        <div class="lfx-grid" />
        <div class="lfx-grid-glow" />
        <div class="lfx-layer lfx-spot" />
        <div class="lfx-layer lfx-vignette" />
      </template>
      <template v-else-if="fx === 'topo'">
        <div
          ref="map"
          class="lfx-map"
        />
        <div class="lfx-layer lfx-map-shade" />
        <div
          v-if="!contained"
          class="max-md:hidden"
        >
          <div class="lfx-rail-bar">
            <i />
          </div>
          <p class="lfx-rail-tag m-0 hidden font-mono text-[10px] leading-[1.5] tracking-[0.14em] whitespace-nowrap text-accent-text min-[1560px]:block">
            SEKTOR {{ tag.nr }}
            <span class="block text-ink-dim">{{ tag.title }}</span>
            <span class="block text-ink-dim">{{ tag.grid }}</span>
          </p>
        </div>
      </template>
      <template v-else-if="fx === 'licht'">
        <div
          v-for="n in 3"
          :key="n"
          ref="orbs"
          class="lfx-orb"
          :class="`lfx-orb-${n}`"
        />
        <div class="lfx-layer lfx-grain" />
      </template>
      <template v-else-if="fx === 'flagge'">
        <img
          class="lfx-flag"
          src="/img/hero/eudef-flag.webp"
          alt=""
        >
        <div class="lfx-layer lfx-flag-shade" />
      </template>
      <canvas
        v-else-if="fx === 'sterne'"
        ref="canvas"
        class="block h-full w-full"
      />
    </div>
  </div>
</template>
