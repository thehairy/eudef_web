<template>
  <div
    v-if="mode"
    class="pointer-events-none fixed inset-0 z-[90] overflow-hidden"
    aria-hidden="true"
  >
    <div
      v-if="mode === 'walk' || mode === 'peek'"
      class="app-idle-figure absolute bottom-0"
      :class="mode === 'walk' ? 'app-idle-walk' : 'app-idle-peek'"
      @animationend="done"
    >
      <svg
        viewBox="0 0 16 12"
        class="h-18 w-24"
        shape-rendering="crispEdges"
      >
        <path
          v-for="part in sprite"
          :key="part.fill"
          :d="part.d"
          :fill="part.fill"
        />
      </svg>
    </div>
    <div
      v-else-if="mode === 'word'"
      class="absolute bottom-6 right-6 font-display text-2xl font-bold uppercase tracking-wider text-accent"
    >
      <span
        v-for="(ch, i) in word"
        :key="i"
        class="app-idle-letter inline-block"
        :data-i="i"
      >{{ ch }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
/* Kleine Animationen am Rand: rein clientseitig, ohne Klicks abzufangen, in automatisierten Browsern aus */
type Mode = 'walk' | 'peek' | 'word' | null

const mode = ref<Mode>(null)
const word = ['g', 'o', 'o', 'o', 'o', 'o', 'r', 't']
const palette: Record<string, string> = {
  B: '#8a5a36', H: '#946240', D: '#6e4528', E: '#1a1a1a', N: '#3b2516', O: '#f28c28', G: '#3d7a32',
}
const base = [
  '................',
  '................',
  '..........D.D...',
  '.........HHHHHH.',
  '...BBBBBBHHEHHHH',
  '..BBBBBBBHHHHHHN',
  '.BBBBBBBBBHHHHHN',
  '.BBBBBBBBBBHHHH.',
  '.BBBBBBBBBBBB...',
  '..BBBBBBBBBBB...',
  '..DD.DD...DD.DD.',
  '..DD.DD...DD.DD.',
]
const top = ['............G...', '...........OOO..', '..........DOOO..']
function toPaths(rows: string[]) {
  const out: Record<string, string> = {}
  rows.forEach((row, y) => [...row].forEach((c, x) => {
    if (palette[c]) out[c] = `${out[c] ?? ''}M${x} ${y}h1v1h-1z`
  }))
  return Object.entries(out).map(([c, d]) => ({ fill: palette[c]!, d }))
}
const sprites = { walk: toPaths(base), peek: toPaths([...top, ...base.slice(3)]) }
const sprite = computed(() => (mode.value === 'peek' ? sprites.peek : sprites.walk))
const seq = 'capybara'
const seqAlt = 'kapibara'
let typed = ''
let taps: number[] = []
let timer: number | undefined

function show(next: Exclude<Mode, null>) {
  if (mode.value) return
  mode.value = next
  /* Fallback, falls keine animationend-Ereignisse kommen (z. B. reduzierte Bewegung) */
  window.clearTimeout(timer)
  timer = window.setTimeout(done, next === 'word' ? 4200 : 7000)
}
function done() {
  window.clearTimeout(timer)
  mode.value = null
}

function onKey(e: KeyboardEvent) {
  const t = e.target as HTMLElement | null
  if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return
  if (e.key.length !== 1) return
  typed = (typed + e.key.toLowerCase()).slice(-seq.length)
  if (typed === seq || typed === seqAlt) {
    typed = ''
    show('walk')
  }
}
function onClick(e: MouseEvent) {
  const t = e.target as HTMLElement | null
  if (!(t instanceof HTMLImageElement) || !t.src.includes('emblem')) return
  const now = Date.now()
  taps = [...taps.filter(x => now - x < 2500), now]
  if (taps.length >= 6) {
    taps = []
    show('peek')
  }
}

onMounted(() => {
  if (navigator.webdriver) return
  window.addEventListener('keydown', onKey)
  window.addEventListener('click', onClick, true)
  const router = useRouter()
  let shown = sessionStorage.getItem('app-idle') === '1'
  router.afterEach(() => {
    if (shown || Math.random() > 1 / 300) return
    shown = true
    sessionStorage.setItem('app-idle', '1')
    window.setTimeout(() => show('word'), 1500)
  })
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKey)
  window.removeEventListener('click', onClick, true)
})
</script>

<style scoped>
.app-idle-walk { left: 0; animation: app-idle-walk 6s linear forwards; }
.app-idle-walk svg { animation: app-idle-bob .4s steps(2) infinite; }
.app-idle-peek { right: 2rem; animation: app-idle-peek 3.2s ease-in-out forwards; }
.app-idle-letter { animation: app-idle-wave 1.1s ease-in-out 3, app-idle-fade 4s ease-in-out forwards; }
.app-idle-letter[data-i="1"] { animation-delay: .08s, 0s; }
.app-idle-letter[data-i="2"] { animation-delay: .16s, 0s; }
.app-idle-letter[data-i="3"] { animation-delay: .24s, 0s; }
.app-idle-letter[data-i="4"] { animation-delay: .32s, 0s; }
.app-idle-letter[data-i="5"] { animation-delay: .4s, 0s; }
.app-idle-letter[data-i="6"] { animation-delay: .48s, 0s; }
.app-idle-letter[data-i="7"] { animation-delay: .56s, 0s; }

@keyframes app-idle-walk { from { transform: translateX(-8rem); } to { transform: translateX(calc(100vw + 2rem)); } }
.app-idle-walk { animation-timing-function: steps(90); }
@keyframes app-idle-bob { from { transform: translateY(0); } to { transform: translateY(-12px); } }
@keyframes app-idle-peek { 0%, 100% { transform: translateY(100%); } 25%, 75% { transform: translateY(10%); } }
@keyframes app-idle-wave { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-10px); } }
@keyframes app-idle-fade { 0% { opacity: 0; } 15%, 80% { opacity: 1; } 100% { opacity: 0; } }

@media (prefers-reduced-motion: reduce) {
  .app-idle-walk, .app-idle-walk svg, .app-idle-peek { animation: none; }
  .app-idle-walk { left: 2rem; }
  .app-idle-letter { animation: none; }
}
</style>
