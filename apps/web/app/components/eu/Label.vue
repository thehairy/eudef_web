<script setup lang="ts">
/** Mono-Label (eu-label): Kartenköpfe, Spaltenköpfe, Legenden. Text in VERSALIEN im Markup. */
defineOptions({ inheritAttrs: false })
defineProps<{ as?: string }>()
const { rest, cls } = useEuAttrs(() => 'font-mono text-[11px] tracking-[0.12em] text-ink-dim')
</script>

<template>
  <component
    :is="as ?? 'span'"
    v-bind="rest"
    :class="cls"
  >
    <slot />
  </component>
</template>
