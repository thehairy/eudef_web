<script setup lang="ts">
/* Truppensymbol im NATO-Format (Infanterie: Rahmen mit Kreuz), Führungsebene darüber */
defineProps<{ echelon?: string | null, label?: string, color?: string }>()
</script>

<template>
  <span class="inline-flex flex-col items-center gap-0.5">
    <span
      v-if="echelon"
      class="type-data leading-none text-ink-muted"
    >{{ echelon }}</span>
    <svg
      width="44"
      height="28"
      viewBox="0 0 44 28"
      aria-hidden="true"
    >
      <rect
        x="1"
        y="1"
        width="42"
        height="26"
        rx="1"
        fill="none"
        :stroke="color ?? 'currentColor'"
        stroke-width="1.5"
      />
      <path
        d="M1 1 L43 27 M43 1 L1 27"
        :stroke="color ?? 'currentColor'"
        stroke-width="1"
        opacity="0.7"
      />
    </svg>
    <span
      v-if="label"
      class="type-tag text-ink-soft"
    >{{ label }}</span>
  </span>
</template>
