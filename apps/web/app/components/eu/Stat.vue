<script setup lang="ts">
/** Kennzahl-Kachel (eu-stat): Mono-Label, Display-Wert, optionale Unterzeile. */
defineProps<{ label: string, value?: string | number, sub?: string, as?: string }>()
</script>

<template>
  <component
    :is="as ?? 'div'"
    class="bg-surface-200 px-5 py-4.5"
  >
    <div class="font-mono text-[11px] uppercase tracking-[0.12em] text-ink-dim">
      {{ label }}
    </div>
    <div class="mt-1.5 font-display text-[36px] font-bold leading-none">
      <slot>{{ value }}</slot>
    </div>
    <div
      v-if="sub || $slots.sub"
      class="mt-1 text-[13px] text-ink-muted"
    >
      <slot name="sub">
        {{ sub }}
      </slot>
    </div>
  </component>
</template>
