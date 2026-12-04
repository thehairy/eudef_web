<script setup lang="ts">
/** Kachelgruppe (StatTile im Design System): Kacheln mit 1px Lücke auf line statt einzelner Karten. */
defineProps<{ min?: string, as?: string }>()
</script>

<template>
  <component
    :is="as ?? 'div'"
    class="grid gap-px overflow-hidden rounded-md border border-line bg-line"
    :style="{ gridTemplateColumns: `repeat(auto-fit, minmax(${min ?? '170px'}, 1fr))` }"
  >
    <slot />
  </component>
</template>
