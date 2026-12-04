<script setup lang="ts">
import { tv } from 'tailwind-variants'

/**
 * Chip aus dem Design System (StatusChip, Badge): Mono, Versalien, Farbe nach fester Zuordnung,
 * der Text trägt immer die Bedeutung. Für Mitglieds- und Teilnahmestatus <EuStatusChip> nehmen.
 */
defineOptions({ inheritAttrs: false })
const props = withDefaults(defineProps<{
  variant?: 'ok' | 'pending' | 'reserve' | 'muted' | 'dim' | 'danger' | 'gold' | 'rule' | 'free'
  size?: 's' | 'm'
}>(), { variant: 'muted', size: 'm' })

const chip = tv({
  base: 'inline-flex items-center gap-1 whitespace-nowrap rounded-xs border border-transparent font-mono uppercase tracking-[0.06em]',
  variants: {
    variant: {
      ok: 'bg-accent-soft text-accent-text',
      pending: 'border-warn text-warn-text',
      reserve: 'bg-warn-soft text-warn-text',
      muted: 'border-line-strong text-ink-muted',
      dim: 'border-dashed border-line-strong text-ink-dim',
      danger: 'border-danger-text bg-danger-soft text-danger-text',
      // Ergänzungen aus den Tokens (Slotfreigaben): fest ab UP, Regel, freigeschaltet
      gold: 'border-gold-line bg-[rgba(224,164,58,0.14)] text-gold-text',
      rule: 'bg-[rgba(180,165,248,0.14)] text-rule-text',
      free: 'bg-[rgba(127,209,174,0.14)] text-ok-text',
    },
    size: {
      s: 'px-1.5 py-px text-[10px]',
      m: 'px-1.75 py-0.5 text-[11px]',
    },
  },
})
const { rest, cls } = useEuAttrs(() => chip({ variant: props.variant, size: props.size }))
</script>

<template>
  <span
    v-bind="rest"
    :class="cls"
  ><slot /></span>
</template>
