<script setup lang="ts">
/* Ein Wert aus NUXT_PUBLIC_LEGAL_*; fehlt er, erscheint der Platzhalter in eckigen Klammern (Warnfarbe). */
defineProps<{ value: string, placeholder: string }>()
</script>

<template>
  <template v-if="value">
    {{ value }}
  </template>
  <span
    v-else
    class="placeholder"
  >[{{ placeholder }}]</span>
</template>
