<script setup lang="ts">
/** Schalter an/aus für die Konfiguration (role="switch"); ohne sichtbare Beschriftung immer mit `label` */
const model = defineModel<boolean>({ required: true })
defineProps<{ label: string, disabled?: boolean }>()
</script>

<template>
  <button
    type="button"
    role="switch"
    :aria-checked="model"
    :aria-label="label"
    :title="label"
    :disabled="disabled"
    class="relative inline-block h-5 w-8.5 shrink-0 cursor-pointer rounded-full border border-line-control bg-surface-300 align-middle transition-colors aria-checked:border-accent aria-checked:bg-accent disabled:cursor-not-allowed disabled:opacity-50"
    @click="model = !model"
  >
    <span
      class="absolute top-0.5 size-3.5 rounded-full transition-[left]"
      :class="model ? 'left-4 bg-on-accent' : 'left-0.5 bg-ink-dim'"
    />
  </button>
</template>
