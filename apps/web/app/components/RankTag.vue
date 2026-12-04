<script setup lang="ts">
/** Rang mit Abzeichen; die Farbe der Ranggruppe ist ein Datenwert */
defineProps<{ rank: { name: string, abbr: string, insignia: string | null, group: string, groupColor: string } | null, size?: number }>()
</script>

<template>
  <span
    v-if="rank"
    class="inline-flex items-center gap-2"
  >
    <img
      v-if="rank.insignia"
      :src="rank.insignia"
      alt=""
      :width="size ?? 22"
      :height="size ?? 22"
      class="shrink-0 object-contain"
    >
    <span
      v-else
      class="inline-block size-2 shrink-0 rounded-full"
      :style="{ background: rank.groupColor }"
      aria-hidden="true"
    />
    <span>{{ rank.name }}</span>
  </span>
  <span
    v-else
    class="text-ink-dim"
  >–</span>
</template>
