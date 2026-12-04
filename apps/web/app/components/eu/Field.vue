<script setup lang="ts">
/** Beschriftetes Feld (FormField im Design System): Beschriftung 13px ink-muted, 6px über dem Feld; Hinweis darunter. */
defineOptions({ inheritAttrs: false })
const props = defineProps<{ label?: string, hint?: string, size?: 's' | 'm' }>()
const { rest, cls } = useEuAttrs(() => ['flex flex-col text-ink-muted', props.size === 's' ? 'gap-1 text-[12px]' : 'gap-1.5 text-[13px]'])
</script>

<template>
  <label
    v-bind="rest"
    :class="cls"
  >
    <slot name="label">{{ label }}</slot>
    <slot />
    <span
      v-if="hint"
      class="text-[12px] text-ink-dim"
    >{{ hint }}</span>
  </label>
</template>
