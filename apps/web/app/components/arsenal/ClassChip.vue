<script setup lang="ts">
import { tv } from 'tailwind-variants'

/**
 * Waffenklasse, Itemklasse oder Arsenal als Chip (Arsenale je Rolle). Klassennamen bleiben, wie sie sind (keine
 * Versalien, anders als EuChip); vorne klein die Art (WAFFEN, ITEMS/ATTIRE, ARSENAL). `missing`: Klasse gibt es in der
 * Arma-DB nicht (mehr), rot. `inherited`: über „Gleich wie“ übernommen, blasser. Mit `as="button"` klickbar.
 */
defineOptions({ inheritAttrs: false })
const props = withDefaults(defineProps<{
  kind: 'weapons' | 'items' | 'arsenals'
  name: string
  missing?: boolean
  inherited?: boolean
  as?: 'span' | 'button'
}>(), { as: 'span' })

const chip = tv({
  base: 'inline-flex max-w-full items-center gap-1.25 rounded-xs border px-2 py-0.5 font-mono text-[12px] leading-4.5 whitespace-nowrap',
  variants: {
    kind: {
      weapons: 'border-transparent bg-accent-soft text-accent-text',
      items: 'border-line-strong bg-bg text-ink-soft',
      arsenals: 'border-dashed border-line-strong text-ink-muted',
    },
    missing: { true: 'border-danger-text bg-danger-soft text-danger-text' },
    inherited: { true: 'opacity-60' },
    clickable: { true: 'cursor-pointer hover:border-accent hover:text-ink' },
  },
})
const { rest, cls } = useEuAttrs(() => chip({ kind: props.kind, missing: props.missing, inherited: props.inherited, clickable: props.as === 'button' }))

const parts = computed(() => {
  if (props.kind === 'items') {
    const m = /^(Items|Attire)_(.+)$/.exec(props.name)
    if (m) return { pre: m[1]!, name: m[2]! }
    return { pre: '', name: props.name }
  }
  return { pre: props.kind === 'weapons' ? 'Waffen' : 'Arsenal', name: props.name }
})
</script>

<template>
  <component
    :is="as"
    v-bind="rest"
    :type="as === 'button' ? 'button' : undefined"
    :class="cls"
  >
    <span
      v-if="parts.pre"
      class="text-[9px] tracking-[0.08em] uppercase"
      :class="kind === 'weapons' && !missing ? 'text-accent-text/70' : 'text-ink-dim'"
    >{{ parts.pre }}</span>
    <span class="truncate">{{ parts.name }}{{ missing ? ' · fehlt' : '' }}</span>
  </component>
</template>
