<script setup lang="ts">
/**
 * Kennzeichen hinter einer Feldbeschriftung (FormField im Design System): Pflichtfelder enden auf „ *“, optionale auf
 * „(optional)“; unter dem Formular steht „* Pflichtfeld“. Für Beschriftungen ohne EuField (Gruppen, Auswahllisten).
 */
defineProps<{ required?: boolean, optional?: boolean }>()
</script>

<template>
  <template v-if="required">
    <span
      class="text-accent-text"
      aria-hidden="true"
    >&nbsp;*</span><span class="sr-only"> (Pflichtfeld)</span>
  </template>
  <span v-else-if="optional">&nbsp;(optional)</span>
</template>
