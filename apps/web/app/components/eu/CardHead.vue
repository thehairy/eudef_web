<script setup lang="ts">
/** Kopfzeile einer Karte (eu-card__head): Mono-Label links, Zähler oder Chip rechts, 14px × 20px, Haarlinie unten. */
defineOptions({ inheritAttrs: false })
const { rest, cls } = useEuAttrs(() => 'flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3.5')
</script>

<template>
  <div
    v-bind="rest"
    :class="cls"
  >
    <slot />
  </div>
</template>
