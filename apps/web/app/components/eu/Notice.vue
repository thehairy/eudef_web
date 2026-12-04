<script setup lang="ts">
import { tv } from 'tailwind-variants'

/** Hinweis im Fluss (Notice im Design System): info, warn, danger, plain. Optional mit Titel. */
defineOptions({ inheritAttrs: false })
const props = withDefaults(defineProps<{ variant?: 'info' | 'warn' | 'danger' | 'plain', title?: string, as?: string }>(), { variant: 'plain' })

const notice = tv({
  base: 'm-0 rounded-md px-3 py-2 text-[13px]',
  variants: {
    variant: {
      info: 'border border-accent bg-accent-soft text-ink',
      warn: 'border border-warn bg-warn-soft text-warn-text',
      danger: 'border border-danger-text bg-danger-soft text-danger-text',
      plain: 'border border-dashed border-line-strong text-ink-muted',
    },
  },
})
const { rest, cls } = useEuAttrs(() => notice({ variant: props.variant }))
</script>

<template>
  <component
    :is="as ?? 'p'"
    v-bind="rest"
    :class="cls"
  >
    <span
      v-if="title"
      class="mb-1 block font-mono text-[11px] uppercase tracking-[0.12em]"
    >{{ title }}</span>
    <slot />
  </component>
</template>
