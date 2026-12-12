<script setup lang="ts">
/**
 * Beschriftetes Feld (FormField im Design System): Beschriftung 13px ink-muted, 6px über dem Feld; Hinweis darunter.
 * `required` hängt „ *“ an die Beschriftung, `optional` „(optional)“ (siehe EuFieldMark).
 */
defineOptions({ inheritAttrs: false })
const props = defineProps<{ label?: string, hint?: string, size?: 's' | 'm', required?: boolean, optional?: boolean }>()
const { rest, cls } = useEuAttrs(() => ['flex flex-col text-ink-muted', props.size === 's' ? 'gap-1 text-[12px]' : 'gap-1.5 text-[13px]'])
</script>

<template>
  <label
    v-bind="rest"
    :class="cls"
  >
    <span v-if="required || optional">{{ label }}<EuFieldMark
      :required="required"
      :optional="optional"
    /></span>
    <slot
      v-else
      name="label"
    >{{ label }}</slot>
    <slot />
    <span
      v-if="hint"
      class="text-[12px] text-ink-dim"
    >{{ hint }}</span>
  </label>
</template>
