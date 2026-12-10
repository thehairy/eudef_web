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
        viewBox="0 0 120 80"
        class="h-16 w-24"
      >
        <ellipse
          cx="58"
          cy="48"
          rx="42"
          ry="22"
          fill="#8a5a36"
        />
        <ellipse
          cx="94"
          cy="36"
          rx="20"
          ry="15"
          fill="#946240"
        />
        <rect
          x="100"
          y="30"
          width="16"
          height="14"
          rx="6"
          fill="#946240"
        />
        <ellipse
          cx="88"
          cy="22"
          rx="5"
          ry="4"
          fill="#6e4528"
        />
        <circle
          cx="100"
          cy="31"
          r="2.2"
          fill="#1a1a1a"
        />
        <ellipse
          cx="114"
          cy="36"
          rx="2.4"
          ry="1.8"
          fill="#3b2516"
        />
        <rect
          x="28"
          y="62"
          width="9"
          height="14"
          rx="3"
          fill="#6e4528"
        />
        <rect
          x="46"
          y="64"
          width="9"
          height="12"
          rx="3"
          fill="#6e4528"
        />
        <rect
          x="70"
          y="62"
          width="9"
          height="14"
          rx="3"
          fill="#6e4528"
        />
        <rect
          x="84"
          y="62"
          width="9"
          height="14"
          rx="3"
          fill="#6e4528"
        />
        <circle
          v-if="mode === 'peek'"
          cx="94"
          cy="16"
          r="7"
          fill="#f28c28"
        />
        <path
          v-if="mode === 'peek'"
          d="M94 9 q3 -5 7 -4"
          stroke="#3d7a32"
          stroke-width="2"
          fill="none"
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
.app-idle-walk svg { animation: app-idle-bob .35s ease-in-out infinite alternate; }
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
@keyframes app-idle-bob { from { transform: translateY(0); } to { transform: translateY(-3px); } }
@keyframes app-idle-peek { 0%, 100% { transform: translateY(100%); } 25%, 75% { transform: translateY(10%); } }
@keyframes app-idle-wave { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-10px); } }
@keyframes app-idle-fade { 0% { opacity: 0; } 15%, 80% { opacity: 1; } 100% { opacity: 0; } }

@media (prefers-reduced-motion: reduce) {
  .app-idle-walk, .app-idle-walk svg, .app-idle-peek { animation: none; }
  .app-idle-walk { left: 2rem; }
  .app-idle-letter { animation: none; }
}
</style>
