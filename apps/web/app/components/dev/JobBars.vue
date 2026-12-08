<script setup lang="ts">
/* 04 Jobs: Balkenstreifen der letzten Läufe (älteste links, Höhe = Dauer), gescheiterte Läufe rot, Tooltip je Lauf */
import type { JobBar } from '@eudef/domain'

withDefaults(defineProps<{ bars: JobBar[], size?: 's' | 'm' }>(), { size: 's' })
</script>

<template>
  <div
    class="flex items-end gap-px"
    :class="size === 's' ? 'h-4.5 w-[124px]' : 'h-12 w-full max-w-[520px] gap-0.5'"
    data-testid="job-bars"
  >
    <span
      v-if="!bars.length"
      class="self-center text-[11px] text-ink-dim"
    >noch keine Läufe</span>
    <i
      v-for="(b, i) in bars"
      :key="i"
      class="block min-w-0 flex-1 rounded-t-[1px]"
      :class="b.ok ? (b.manual ? 'bg-accent-text' : 'bg-ok-text/60') : 'bg-danger-text'"
      :style="{ height: `${b.h}%` }"
      :title="b.tip"
      :data-ok="b.ok"
    />
  </div>
</template>
