<script setup lang="ts">
/*
 * Galerie als Diashow (06.10 Landingpage, Wunsch Landingpage-Gestaltung): Die Bilder liegen übereinander und
 * wechseln mit Weichzeichner, das alte Bild wird unscharf und blendet aus, das neue kommt unscharf und wird
 * scharf. Mit Pause-Knopf (WCAG 2.2.2), hält bei Maus/Fokus an, läuft nur sichtbar, bei „Bewegung reduzieren“
 * startet sie nicht und blendet nur über.
 */
import { landingImageUrl } from '~/utils/landing'

const props = defineProps<{ items: Record<string, string>[], interval: string, title: string }>()

const slides = computed(() => props.items.filter(x => x.img))
const ms = computed(() => (Number(props.interval) || 6) * 1000)
const index = ref(0)
const stopped = ref(false)
const hover = ref(false)
const focus = ref(false)
const visible = ref(true)
const pageVisible = ref(true)

const running = computed(() => !stopped.value && !hover.value && !focus.value && visible.value && pageVisible.value && slides.value.length > 1)

watch(() => slides.value.length, (n) => {
  if (index.value >= n) index.value = 0
})

function go(i: number) {
  const n = slides.value.length
  if (n) index.value = (i + n) % n
}

let timer: ReturnType<typeof setTimeout> | undefined
function schedule() {
  clearTimeout(timer)
  if (running.value) timer = setTimeout(() => go(index.value + 1), ms.value)
}
/* Nach jedem Wechsel (auch per Hand) beginnt die Wartezeit neu */
watch([running, index, ms], schedule)

const root = ref<HTMLElement>()
let observer: IntersectionObserver | undefined
function onVisibility() {
  pageVisible.value = document.visibilityState !== 'hidden'
}
onMounted(() => {
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) stopped.value = true
  onVisibility()
  document.addEventListener('visibilitychange', onVisibility)
  if (root.value && 'IntersectionObserver' in window) {
    observer = new IntersectionObserver(([e]) => {
      visible.value = !!e?.isIntersecting
    })
    observer.observe(root.value)
  }
  schedule()
})
onBeforeUnmount(() => {
  clearTimeout(timer)
  observer?.disconnect()
  document.removeEventListener('visibilitychange', onVisibility)
})

function onFocusOut(e: FocusEvent) {
  if (!root.value?.contains(e.relatedTarget as Node | null)) focus.value = false
}
</script>

<template>
  <div
    v-if="slides.length"
    ref="root"
    class="max-w-[1100px]"
    role="region"
    aria-roledescription="Diashow"
    :aria-label="title || 'Bilder aus Einsätzen'"
    data-testid="landing-slideshow"
    @mouseenter="hover = true"
    @mouseleave="hover = false"
    @focusin="focus = true"
    @focusout="onFocusOut"
  >
    <div
      class="relative aspect-video w-full overflow-hidden rounded-md border border-line bg-surface-300"
      :aria-live="running ? 'off' : 'polite'"
    >
      <img
        v-for="(it, i) in slides"
        :key="i"
        class="absolute inset-0 h-full w-full object-cover transition-[opacity,filter,transform] duration-[1400ms] ease-in-out motion-reduce:transition-opacity motion-reduce:blur-none motion-reduce:scale-100"
        :class="i === index ? 'opacity-100 blur-0 scale-100' : 'opacity-0 blur-[18px] scale-[1.04]'"
        :src="landingImageUrl(it.img)"
        :alt="it.alt"
        :aria-hidden="i !== index || undefined"
        :loading="i === 0 ? 'eager' : 'lazy'"
        :data-testid="i === index ? 'landing-slide-active' : undefined"
      >
      <template v-if="slides.length > 1">
        <button
          type="button"
          class="absolute top-1/2 left-3 grid size-11 -translate-y-1/2 cursor-pointer place-items-center rounded-full border border-line bg-bg/70 text-ink hover:bg-bg"
          aria-label="Vorheriges Bild"
          data-testid="landing-slide-prev"
          @click="go(index - 1)"
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            aria-hidden="true"
          ><path d="M15 6l-6 6 6 6" /></svg>
        </button>
        <button
          type="button"
          class="absolute top-1/2 right-3 grid size-11 -translate-y-1/2 cursor-pointer place-items-center rounded-full border border-line bg-bg/70 text-ink hover:bg-bg"
          aria-label="Nächstes Bild"
          data-testid="landing-slide-next"
          @click="go(index + 1)"
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            aria-hidden="true"
          ><path d="M9 6l6 6-6 6" /></svg>
        </button>
      </template>
    </div>

    <div
      v-if="slides.length > 1"
      class="mt-3 flex items-center gap-3"
    >
      <button
        type="button"
        class="grid size-9 cursor-pointer place-items-center rounded-full border border-line-control bg-bg text-ink hover:border-accent"
        :aria-label="stopped ? 'Diashow abspielen' : 'Diashow anhalten'"
        data-testid="landing-slide-toggle"
        @click="stopped = !stopped"
      >
        <svg
          v-if="stopped"
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="currentColor"
          aria-hidden="true"
        ><path d="M8 5l12 7-12 7z" /></svg>
        <svg
          v-else
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="currentColor"
          aria-hidden="true"
        ><path d="M7 5h4v14H7zM13 5h4v14h-4z" /></svg>
      </button>
      <div class="flex flex-wrap items-center gap-1">
        <button
          v-for="(it, i) in slides"
          :key="i"
          type="button"
          class="grid size-6 cursor-pointer place-items-center border-0 bg-transparent p-0"
          :aria-label="`Bild ${i + 1} von ${slides.length}`"
          :aria-current="i === index || undefined"
          @click="go(i)"
        >
          <span
            class="block h-1.5 rounded-full transition-[width,background-color] duration-300"
            :class="i === index ? 'w-5 bg-accent' : 'w-1.5 bg-line-control'"
          />
        </button>
      </div>
      <span class="ml-auto font-mono text-[12px] tracking-[0.14em] text-ink-muted">
        {{ String(index + 1).padStart(2, '0') }} / {{ String(slides.length).padStart(2, '0') }}
      </span>
    </div>
  </div>
</template>
