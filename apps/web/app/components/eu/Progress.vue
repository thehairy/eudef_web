<script setup lang="ts">
/** Fortschrittsbalken (ProgressBar im Design System): optional Kopf mit Beschriftung und Mono-Wert, 6px Spur auf line. */
defineProps<{ percent: number, label?: string, value?: string, open?: boolean }>()
</script>

<template>
  <div>
    <div
      v-if="label || value"
      class="mb-2 flex justify-between gap-3 text-[13px]"
    >
      <span class="text-ink-muted">{{ label }}</span><span class="font-mono">{{ value }}</span>
    </div>
    <div class="h-1.5 rounded-[3px] bg-line">
      <div
        class="h-1.5 rounded-[3px]"
        :class="open ? 'bg-ink-muted' : 'bg-accent'"
        :style="{ width: `${Math.max(0, Math.min(100, percent))}%` }"
      />
    </div>
  </div>
</template>
