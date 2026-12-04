<script setup lang="ts">
/** OE-Kürzel mit der Farbe aus dem Datensatz */
defineProps<{ unit: { short: string, color: string } | null }>()
</script>

<template>
  <span
    v-if="unit"
    class="inline-flex items-center gap-1.5"
  >
    <span
      class="inline-block h-3 w-1 shrink-0 rounded-xs"
      :style="{ background: unit.color }"
      aria-hidden="true"
    />
    {{ unit.short }}
  </span>
  <span
    v-else
    class="text-ink-dim"
  >–</span>
</template>
