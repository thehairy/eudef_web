<script setup lang="ts">
/* 11 Im Portal: Ort als „02 Missionen › Op Nordwind“; Personalakten anderer kursiv mit Hinweis */
import type { PlaceCrumb } from '~/utils/presence-place'

defineProps<{ crumbs: PlaceCrumb[], short?: boolean }>()
</script>

<template>
  <span class="inline-flex flex-wrap items-center gap-1 text-ink">
    <template
      v-for="(c, i) in crumbs"
      :key="i"
    >
      <span
        v-if="i"
        class="text-[11px] text-ink-dim"
      >›</span>
      <span
        :class="c.priv ? 'italic text-ink-muted' : ''"
        :title="c.priv ? 'Wessen Akte jemand ansieht, erfasst das Portal nicht.' : undefined"
      ><span
        v-if="c.no && !short"
        class="mr-1 font-mono text-[10.5px] text-ink-dim"
      >{{ c.no }}</span>{{ c.label }}</span>
    </template>
  </span>
</template>
