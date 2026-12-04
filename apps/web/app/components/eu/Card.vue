<script setup lang="ts">
/**
 * Karte aus dem Design System: surface-200, 1px line, radius-md, keine Schatten.
 * Kopfzeile (#head) mit Mono-Label links und optionalem Zusatz rechts (#aside), Inhalt im Standard-Slot.
 * `label` setzt das Mono-Label ohne eigenen Kopf-Slot; `dashed` für Platzhalter.
 */
defineOptions({ inheritAttrs: false })
const props = defineProps<{ label?: string, dashed?: boolean, as?: string }>()
const { rest, cls } = useEuAttrs(() => ['rounded-md border bg-surface-200', props.dashed ? 'border-dashed border-line-strong' : 'border-line'])
</script>

<template>
  <component
    :is="as ?? 'section'"
    v-bind="rest"
    :class="cls"
  >
    <EuCardHead v-if="label || $slots.head || $slots.aside">
      <slot name="head">
        <EuLabel>{{ label }}</EuLabel>
      </slot>
      <slot name="aside" />
    </EuCardHead>
    <slot />
  </component>
</template>
