<script setup lang="ts">
/**
 * Taktisches Zeichen im Organigramm (NATO, befreundet): Stab/Verwaltung mit „ADM“, Infanterie mit Kreuz.
 * `echelon` steht als Führungsebene über dem Rahmen (z. B. „I“ für die Kompanie).
 */
withDefaults(defineProps<{ kind: 'adm' | 'inf', echelon?: string | null, size?: 's' | 'l' }>(), { size: 's', echelon: null })
</script>

<template>
  <span
    class="relative flex flex-none items-center justify-center border-2 border-bg-deep bg-[#80D8F8] font-mono font-bold leading-none text-bg-deep outline outline-[#80D8F8]"
    :class="size === 'l' ? 'h-9 w-14 text-[12px]' : 'h-5.5 w-8.5 text-[9px]'"
    aria-hidden="true"
  >
    <svg
      v-if="kind === 'inf'"
      class="absolute inset-0 size-full"
      viewBox="0 0 46 30"
      preserveAspectRatio="none"
    ><path
      d="M0 0L46 30M46 0L0 30"
      stroke="currentColor"
      stroke-width="1.6"
      fill="none"
    /></svg>
    <template v-else>ADM</template>
    <span
      v-if="echelon"
      class="absolute inset-x-0 -top-4 text-center font-mono text-[12px] font-normal tracking-[2px] text-ink"
    >{{ echelon }}</span>
  </span>
</template>
