<script setup lang="ts">
/** Checkbox mit Beschriftung daneben (eu-check + Text 13px), v-model als Boolean */
const model = defineModel<boolean>({ default: false })
defineProps<{ disabled?: boolean }>()
</script>

<template>
  <label class="inline-flex cursor-pointer items-center gap-2 text-[13px] text-ink-soft">
    <EuCheck
      class="shrink-0"
      :checked="model"
      :disabled="disabled"
      @change="model = ($event.target as HTMLInputElement).checked"
    />
    <slot />
  </label>
</template>
