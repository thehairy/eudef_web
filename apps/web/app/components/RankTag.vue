<script setup lang="ts">
/* Rang mit Abzeichen wie in der Mitgliederliste der Demo (48×20) */
defineProps<{ rank: { name: string, abbr: string, insignia: string | null, group: string, groupColor: string } | null }>()
</script>

<template>
  <span
    v-if="rank"
    class="items-center gap-2 inline-flex"
  >
    <img
      v-if="rank.insignia"
      class="w-12 h-5 object-contain flex-none"
      :src="rank.insignia"
      :alt="`Rangabzeichen ${rank.name}`"
      :title="`Rangabzeichen ${rank.name}`"
      width="48"
      height="20"
    >
    <span>{{ rank.name }}</span>
  </span>
  <span v-else>—</span>
</template>
