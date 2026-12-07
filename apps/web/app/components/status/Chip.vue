<script setup lang="ts">
/** Zustand als Chip in Versalien (Design System: Chips in Mono, 10 px); Text optional überschreibbar */
import { STATUS_STATE_LABEL, type StatusState } from '@eudef/domain'

defineProps<{ state: StatusState, text?: string }>()
</script>

<template>
  <span
    class="inline-flex shrink-0 items-center gap-1.5 rounded-xs border px-1.5 font-mono text-[10px] leading-[1.8] font-semibold tracking-[0.1em] whitespace-nowrap uppercase"
    :class="{
      'border-ok-text text-ok-text': state === 'ok',
      'border-warn bg-warn-soft text-warn-text': state === 'slow',
      'border-danger bg-danger-soft text-danger-text': state === 'down',
      'border-accent bg-accent-soft text-accent-text': state === 'maint',
      'border-line-strong text-ink-dim': state === 'off',
      'border-dashed border-line-strong text-ink-dim': state === 'unknown',
    }"
    :data-state="state"
  >
    <StatusDot
      :state="state"
      class="size-1.5! shadow-none!"
    />
    {{ text ?? STATUS_STATE_LABEL[state] }}
  </span>
</template>
