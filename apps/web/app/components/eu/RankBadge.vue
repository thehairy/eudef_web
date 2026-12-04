<script setup lang="ts">
/** Rangabzeichen mit Name (RankBadge im Design System): 48×20, groß 80×33. */
withDefaults(defineProps<{
  rank: { name: string, abbr?: string, insignia: string | null } | null
  size?: 'm' | 'l'
  showName?: boolean
}>(), { size: 'm', showName: true })
</script>

<template>
  <span
    v-if="rank"
    class="inline-flex items-center gap-2"
  >
    <img
      v-if="rank.insignia"
      :src="rank.insignia"
      :alt="`Rangabzeichen ${rank.name}`"
      :title="`Rangabzeichen ${rank.name}`"
      :width="size === 'l' ? 80 : 48"
      :height="size === 'l' ? 33 : 20"
      class="block flex-none object-contain"
      :class="size === 'l' ? 'h-8.25 w-20' : 'h-5 w-12'"
    >
    <span v-if="showName">{{ rank.name }}</span>
  </span>
  <span v-else>—</span>
</template>
