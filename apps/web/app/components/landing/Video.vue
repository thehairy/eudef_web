<script setup lang="ts">
/*
 * YouTube-Video mit Zwei-Klick-Lösung: Bis zum Klick wird nichts von YouTube geladen (kein Vorschaubild).
 * Danach das Video über youtube-nocookie.com.
 */
import { youtubeId } from '@eudef/domain'

const props = defineProps<{ url: string, title: string }>()
const id = computed(() => youtubeId(props.url))
const play = ref(false)
</script>

<template>
  <div
    v-if="id"
    class="relative aspect-video w-full overflow-hidden rounded-md border border-line bg-surface-300"
  >
    <iframe
      v-if="play"
      class="absolute inset-0 h-full w-full border-0"
      :src="`https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`"
      :title="title || 'Video'"
      allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
      allowfullscreen
      referrerpolicy="strict-origin-when-cross-origin"
    />
    <button
      v-else
      type="button"
      class="absolute inset-0 flex cursor-pointer flex-col items-center justify-center gap-3 border-0 bg-transparent p-6 text-center text-ink"
      data-testid="landing-video-play"
      @click="play = true"
    >
      <svg
        width="56"
        height="56"
        viewBox="0 0 24 24"
        fill="none"
        stroke="var(--accent-text)"
        stroke-width="1.5"
        aria-hidden="true"
      ><circle
        cx="12"
        cy="12"
        r="10"
      /><path d="M10 8l6 4-6 4z" /></svg>
      <span class="font-semibold">Video abspielen</span>
      <span class="max-w-[420px] text-[13px] text-ink-muted">Das Video kommt von YouTube. Erst mit dem Klick wird es geladen, dabei gehen Daten an YouTube (Google).</span>
    </button>
  </div>
</template>
