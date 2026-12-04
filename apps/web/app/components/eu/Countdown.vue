<script setup lang="ts">
/** Countdown bis zum nächsten Einsatz (eu-countdown): Zellen mit Mono-Ziffern und Einheit. */
defineProps<{ tiles: { v: string, l: string }[] }>()
</script>

<template>
  <div class="flex flex-wrap gap-2.5">
    <div
      v-for="t in tiles"
      :key="t.l"
      class="min-w-19 rounded-md border border-line bg-bg px-3 py-2.5 text-center"
    >
      <div class="font-mono text-[34px] font-medium leading-none">
        {{ t.v }}
      </div>
      <div class="mt-1.5 font-mono text-[10px] tracking-[0.14em] text-ink-dim">
        {{ t.l }}
      </div>
    </div>
  </div>
</template>
