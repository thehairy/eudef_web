<script setup lang="ts">
/** Auswahlkachel der Login-Karte (eu-choice): Titel und Unterzeile; `primary` mit accent-Rahmen für die empfohlene Wahl. */
defineProps<{ title: string, sub?: string, primary?: boolean }>()
</script>

<template>
  <button
    type="button"
    class="flex cursor-pointer flex-col items-start gap-0.5 rounded-md border bg-bg px-4 py-3.5 text-left font-sans text-[15px] text-ink no-underline disabled:cursor-not-allowed disabled:opacity-50"
    :class="primary ? 'border-accent' : 'border-line-control'"
  >
    <span class="font-semibold">{{ title }}</span>
    <span
      v-if="sub"
      class="text-[13px] text-ink-muted"
    >{{ sub }}</span>
  </button>
</template>
