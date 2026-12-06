<script setup lang="ts">
/* Symbole für Karten der Landingpage (LANDING_ICONS); Strichzeichnungen in accent-text wie in der Demo */
defineProps<{ name: string, size?: number }>()
</script>

<template>
  <svg
    :width="size ?? 28"
    :height="size ?? 28"
    viewBox="0 0 24 24"
    fill="none"
    stroke="var(--accent-text)"
    stroke-width="1.75"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <template v-if="name === 'people'"><circle
      cx="9"
      cy="8"
      r="3.5"
    /><path d="M2.5 20c0-3.6 2.9-6.5 6.5-6.5s6.5 2.9 6.5 6.5" /><circle
      cx="17"
      cy="9"
      r="2.5"
    /><path d="M17 14c2.8 0 4.5 2 4.5 5" /></template>
    <template v-else-if="name === 'target'"><circle
      cx="12"
      cy="12"
      r="8.5"
    /><circle
      cx="12"
      cy="12"
      r="3"
    /><path d="M12 1.5v4M12 18.5v4M1.5 12h4M18.5 12h4" /></template>
    <path
      v-else-if="name === 'check'"
      d="M4 12.5l5 5L20 6.5"
    />
    <template v-else-if="name === 'book'"><path d="M4 4.5h6a2 2 0 0 1 2 2V20a1.5 1.5 0 0 0-1.5-1.5H4z" /><path d="M20 4.5h-6a2 2 0 0 0-2 2V20a1.5 1.5 0 0 1 1.5-1.5H20z" /></template>
    <path
      v-else-if="name === 'shield'"
      d="M12 2.5l8 3v6c0 5-3.4 8.6-8 10-4.6-1.4-8-5-8-10v-6z"
    />
    <template v-else-if="name === 'radio'"><rect
      x="5"
      y="8"
      width="14"
      height="13"
      rx="2"
    /><path d="M9 8l6-5.5M9 13h6M9 17h3" /></template>
    <template v-else-if="name === 'map'"><path d="M9 4.5l-5.5 2v13l5.5-2 6 2 5.5-2v-13l-5.5 2z" /><path d="M9 4.5v13M15 6.5v13" /></template>
    <template v-else-if="name === 'clock'"><circle
      cx="12"
      cy="12"
      r="9"
    /><path d="M12 7v5l3.5 2" /></template>
    <path
      v-else-if="name === 'star'"
      d="M12 3l2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3 6.4 20.2l1.1-6.2L3 9.6l6.2-.9z"
    />
    <template v-else-if="name === 'server'"><rect
      x="3.5"
      y="4"
      width="17"
      height="7"
      rx="1.5"
    /><rect
      x="3.5"
      y="13"
      width="17"
      height="7"
      rx="1.5"
    /><path d="M7 7.5h.01M7 16.5h.01" /></template>
  </svg>
</template>
