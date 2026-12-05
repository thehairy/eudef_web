<script setup lang="ts">
/** Art eines Events als Chip (Hauptevent gefüllt, sonst Kontur in der Farbe der Art), wie in der Demo */
import { EVENT_TYPES } from '@eudef/domain'

const props = defineProps<{ type: string, size?: 's' | 'm' }>()
const t = computed(() => EVENT_TYPES.find(x => x.key === props.type) ?? { label: props.type, color: '#7C8595', key: props.type })
const style = computed(() => (props.type === 'main_event'
  ? { background: t.value.color, color: '#0B0D10', borderColor: t.value.color }
  : { color: t.value.color, borderColor: t.value.color }))
</script>

<template>
  <span
    class="inline-flex items-center whitespace-nowrap rounded-xs border font-mono uppercase tracking-[0.08em]"
    :class="size === 's' ? 'px-1.5 py-px text-[10px]' : 'px-2 py-0.5 text-[11px]'"
    :style="style"
  >{{ t.label }}</span>
</template>
