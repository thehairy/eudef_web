<script setup lang="ts">
/* Kachel der Entwicklerportal-Übersicht: Bezeichnung, großer Wert, Unterzeile; linke Kante zeigt den Zustand */
defineProps<{ to: string, label: string, value: string | number, sub?: string, state?: 'ok' | 'warn' | 'err' | 'run' }>()
const EDGE = { ok: 'border-l-ok-text', warn: 'border-l-warn', err: 'border-l-danger-text', run: 'border-l-accent' } as const
</script>

<template>
  <NuxtLink
    :to="to"
    class="flex min-w-0 flex-col gap-1.5 rounded-md border border-l-[3px] border-line bg-surface-200 px-4 py-3.5 text-inherit no-underline hover:border-accent"
    :class="EDGE[state ?? 'ok']"
    data-testid="dev-tile"
  >
    <EuLabel>{{ label }}</EuLabel>
    <span class="font-display text-[30px] leading-none font-bold text-ink uppercase">{{ value }}</span>
    <span
      v-if="sub"
      class="text-[12px] leading-[1.4] break-words text-ink-muted"
    >{{ sub }}</span>
  </NuxtLink>
</template>
