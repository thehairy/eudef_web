<script setup lang="ts">
import type { RouteLocationRaw } from 'vue-router'

/** Navigationspunkt der Portal-Sidebar (NavItem im Design System): Kennziffer + Text, aktiv mit surface-300 und 3px accent-Kante. */
defineProps<{ to: RouteLocationRaw, no?: string, label: string, active?: boolean, sub?: boolean }>()
</script>

<template>
  <NuxtLink
    :to="to"
    :aria-current="active ? 'page' : undefined"
    class="group flex items-center gap-3 rounded-md border border-transparent bg-transparent px-3 text-left font-medium text-ink-muted no-underline aria-[current=page]:border-line-strong aria-[current=page]:bg-surface-300 aria-[current=page]:text-ink aria-[current=page]:shadow-[inset_3px_0_0_var(--accent)]"
    :class="sub ? 'ml-5.5 min-h-10 text-[13px]' : 'min-h-11 text-[14px]'"
  >
    <span
      v-if="no"
      class="font-mono text-[11px] text-ink-dim group-aria-[current=page]:text-ink-muted"
    >{{ no }}</span>
    <span>{{ label }}</span>
  </NuxtLink>
</template>
