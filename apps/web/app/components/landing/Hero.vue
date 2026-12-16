<script setup lang="ts">
/*
 * Kopfbereich der Landingpage (Baustein „hero“) mit optionaler Info-Leiste im Bild.
 * Varianten: Flagge (Video-Schleife wie bisher), eigenes Bild, kompakt ohne Bild.
 */
import type { LandingBlock } from '@eudef/domain'
import { landingImageUrl } from '~/utils/landing'

const props = defineProps<{ block: LandingBlock, facts?: LandingBlock | null, missionsAnchor?: string | null }>()
const config = useRuntimeConfig()
const f = computed(() => props.block.f)
const v = computed(() => props.block.variant)
const discordHref = computed(() => config.public.discordInvite || '')

// Hero-Video sicher stumm starten (manche Browser übernehmen muted/autoplay nicht aus dem Markup)
const flag = ref<HTMLVideoElement | null>(null)
onMounted(() => {
  const el = flag.value
  if (!el || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
  el.muted = true
  el.play().catch(() => {})
})
// Video anhalten, solange die Seite nicht vorne ist (spart Grafikleistung für Videos in anderen Tabs)
const pageActive = usePageActive()
watch(pageActive, (on) => {
  const el = flag.value
  if (!el || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
  if (on) el.play().catch(() => {})
  else el.pause()
})
</script>

<template>
  <section
    :id="block.id"
    class="hero-bg relative overflow-hidden border-b border-b-line"
    data-testid="landing-hero"
  >
    <template v-if="v === 'video'">
      <video
        ref="flag"
        class="hero-flag"
        src="/img/hero/eudef-flag.mp4"
        poster="/img/hero/eudef-flag.webp"
        autoplay
        muted
        loop
        playsinline
        preload="auto"
        disablepictureinpicture
        aria-hidden="true"
        tabindex="-1"
      />
      <img
        class="hero-flag hero-flag-still"
        src="/img/hero/eudef-flag.webp"
        alt="Wehende Flagge der EUDEF"
      >
      <div
        class="hero-flag-fade"
        aria-hidden="true"
      />
    </template>
    <template v-else-if="v === 'bild' && f.img">
      <img
        class="hero-flag"
        :src="landingImageUrl(f.img)"
        :alt="f.alt"
      >
      <div
        class="hero-flag-fade"
        aria-hidden="true"
      />
    </template>
    <div
      class="relative z-1 max-w-[1440px] my-0 mx-auto px-8 box-border"
      :class="v === 'kompakt' ? 'pt-16 pb-10' : 'pt-32 pb-18'"
    >
      <p
        v-if="f.eyebrow"
        class="mx-0 mt-0 mb-5 font-mono text-[13px] tracking-[0.12em] text-accent-text"
      >
        {{ f.eyebrow }}
      </p>
      <h1
        class="font-display font-bold uppercase m-0 leading-[0.95] tracking-[0.02em] max-w-[960px]"
        :class="v === 'kompakt' ? 'text-[clamp(40px,5vw,64px)]' : 'text-[clamp(48px,7vw,92px)]'"
      >
        {{ f.title }}
      </h1>
      <p
        v-if="f.sub"
        class="text-ink-soft font-semibold mx-0 mt-3.5 mb-0 font-display text-[clamp(24px,3vw,36px)] leading-[1.15] max-w-[820px]"
      >
        {{ f.sub }}
      </p>
      <p
        v-if="f.text"
        class="text-ink-muted mx-0 mt-6 mb-0 text-[18px] max-w-[640px] whitespace-pre-line"
      >
        {{ f.text }}
      </p>
      <div class="flex flex-wrap gap-3 mt-9">
        <EuButton
          v-if="discordHref"
          size="l"
          variant="primary"
          :href="discordHref"
          target="_blank"
          rel="noopener noreferrer"
        >
          Jetzt auf Discord melden
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          ><path d="M5 12h14M13 6l6 6-6 6" /></svg>
        </EuButton>
        <EuButton
          v-if="f.cta2 && missionsAnchor"
          size="l"
          :href="`#${missionsAnchor}`"
        >
          {{ f.cta2 }}
        </EuButton>
      </div>
    </div>
    <!-- Info-Leiste im Bild -->
    <div
      v-if="facts"
      :id="facts.id"
      class="relative z-1 max-w-[1440px] my-0 mx-auto px-8 pt-0 pb-14 box-border"
    >
      <dl class="m-0 grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] border border-line rounded-md bg-[rgba(22,25,32,0.88)]">
        <div
          v-for="(it, i) in facts.items"
          :key="i"
          class="border-r border-line px-5.5 py-4.5 last:border-r-0"
        >
          <EuLabel
            as="dt"
            class="uppercase"
          >
            {{ it.label }}
          </EuLabel>
          <dd class="font-semibold mx-0 mt-1.5 mb-0">
            {{ it.value }}
          </dd>
        </div>
      </dl>
    </div>
  </section>
</template>
