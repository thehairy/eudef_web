<script setup lang="ts">
/* Rang mit Abzeichen wie in der Mitgliederliste der Demo (48×20) */
defineProps<{ rank: { name: string, abbr: string, insignia: string | null, group: string, groupColor: string } | null }>()
</script>

<template>
  <span
    v-if="rank"
    class="pt-center g-8"
    style="display: inline-flex"
  >
    <img
      v-if="rank.insignia"
      :src="rank.insignia"
      :alt="`Rangabzeichen ${rank.name}`"
      :title="`Rangabzeichen ${rank.name}`"
      width="48"
      height="20"
      style="width: 48px; height: 20px; object-fit: contain; flex: none"
    >
    <span>{{ rank.name }}</span>
  </span>
  <span v-else>—</span>
</template>
