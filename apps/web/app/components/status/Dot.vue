<script setup lang="ts">
/** Zustand eines Dienstes als Punkt; der Text steht im Tooltip und für Screenreader */
import { STATUS_STATE_LABEL, type StatusState } from '@eudef/domain'

defineProps<{ state: StatusState, size?: 's' | 'l' }>()
</script>

<template>
  <span
    role="img"
    :aria-label="STATUS_STATE_LABEL[state]"
    :title="STATUS_STATE_LABEL[state]"
    :data-state="state"
    class="inline-block shrink-0 rounded-full"
    :class="[
      size === 'l' ? 'size-3.5' : 'size-2.5',
      {
        'bg-ok-text shadow-[0_0_0_3px_rgba(127,209,174,0.16)]': state === 'ok',
        'bg-warn shadow-[0_0_0_3px_rgba(217,119,6,0.16)]': state === 'slow',
        'bg-danger shadow-[0_0_0_3px_rgba(185,28,28,0.22)]': state === 'down',
        'bg-accent shadow-[0_0_0_3px_var(--accent-soft)]': state === 'maint',
        'bg-ink-dim': state === 'off',
        'border-[1.5px] border-dashed border-ink-dim bg-transparent': state === 'unknown',
      },
    ]"
  />
</template>
