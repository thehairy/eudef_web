<script setup lang="ts">
/** Abschnittstitel mit Akzentbalken links (Demo: „Anstehende Einsätze“) */
defineProps<{ title: string, as?: string }>()
</script>

<template>
  <div class="mb-4 flex flex-wrap items-center justify-between gap-3">
    <component
      :is="as ?? 'h2'"
      class="m-0 border-l-[3px] border-accent pl-3.5 font-display text-[26px] font-bold uppercase leading-tight"
    >
      {{ title }}
    </component>
    <slot />
  </div>
</template>
