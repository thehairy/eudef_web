<script setup lang="ts">
/** Bewaffnung eines Fahrzeugs als Pills (Briefing-Karten und -Tabelle); `max` kürzt mit „+N“ */
const props = defineProps<{ arms: readonly string[], max?: number }>()
const shown = computed(() => (props.max ? props.arms.slice(0, props.max) : props.arms))
const rest = computed(() => props.arms.slice(shown.value.length))
</script>

<template>
  <span
    v-if="arms.length"
    class="flex flex-wrap gap-1"
    data-testid="vehicle-arms"
  >
    <span
      v-for="a in shown"
      :key="a"
      class="inline-flex max-w-full items-center truncate rounded-full border border-line-strong bg-surface-200 px-2 py-px text-[11.5px] leading-[1.3] text-ink-soft"
    >{{ a }}</span>
    <span
      v-if="rest.length"
      class="inline-flex items-center rounded-full border border-dashed border-line-strong px-2 py-px text-[11.5px] leading-[1.3] text-ink-muted"
      :title="rest.join(', ')"
    >+{{ rest.length }}</span>
  </span>
</template>
