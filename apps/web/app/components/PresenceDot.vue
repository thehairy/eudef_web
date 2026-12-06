<script setup lang="ts">
/*
 * Online-Status im Portal als Punkt wie bei Discord: grün = online, gelb = abwesend (5 Min. ohne Eingabe),
 * grau = offline. Der Text steht im Tooltip und für Screenreader.
 */
import { PRESENCE_LABEL, type PresenceState } from '@eudef/domain'
import { fmtAgo } from '~/utils/format'

const props = defineProps<{
  state: PresenceState
  /** Zuletzt im Portal (für offline) */
  lastSeenAt?: string | Date | null
  /** Letzte Eingabe (für abwesend) */
  idleSince?: string | Date | null
}>()

const text = computed(() => {
  if (props.state === 'idle') return props.idleSince ? `Abwesend · keine Eingabe seit ${fmtAgo(props.idleSince).replace(/^vor /, '')}` : 'Abwesend'
  if (props.state === 'offline') return props.lastSeenAt ? `Offline · zuletzt im Portal ${fmtAgo(props.lastSeenAt)}` : 'Offline · noch nie im Portal'
  return PRESENCE_LABEL.online
})
</script>

<template>
  <span
    role="img"
    :aria-label="text"
    :title="text"
    :data-presence="state"
    class="inline-block size-2.5 shrink-0 rounded-full"
    :class="{
      'bg-ok-text shadow-[0_0_0_3px_rgba(127,209,174,0.16)]': state === 'online',
      'bg-warn-text shadow-[0_0_0_3px_rgba(217,119,6,0.16)]': state === 'idle',
      'border-[1.5px] border-ink-dim bg-transparent': state === 'offline',
    }"
  />
</template>
