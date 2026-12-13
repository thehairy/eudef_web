<script setup lang="ts">
/**
 * Eingabefeld (eu-input / eu-select / eu-textarea): 40px, radius-md, Rahmen line-control, Grund bg, Text 14px;
 * `size="s"` 34px und 13px für dichte Formulare. Textareas lassen sich unten rechts in der Höhe ziehen (sichtbarer Griff). Mit v-model oder ungebunden über :value und @change.
 */
defineOptions({ inheritAttrs: false })
const props = withDefaults(defineProps<{ size?: 's' | 'm', as?: 'input' | 'select' | 'textarea' }>(), { size: 'm', as: 'input' })
const model = defineModel<string | number | null | undefined>()
const vnodeProps = getCurrentInstance()?.vnode.props ?? {}
const controlled = 'modelValue' in vnodeProps || 'onUpdate:modelValue' in vnodeProps
const attrs = useAttrs()
const { rest, cls } = useEuAttrs(() => [
  'box-border rounded-md border border-line-control bg-bg font-sans text-ink placeholder:text-ink-dim disabled:opacity-60 [color-scheme:dark]',
  // Lange Optionen dürfen ein <select> nicht über den Rand schieben (Handy)
  props.as === 'select' ? 'max-w-full min-w-0' : '',
  props.as === 'textarea' ? 'eu-textarea-grip resize-y px-3 py-2.5 leading-[1.5] text-[14px]' : props.size === 's' ? 'min-h-8.5 px-2 text-[13px]' : 'min-h-10 px-2.5 text-[14px]',
])
const bound = computed(() => {
  const { value: _v, ...r } = rest.value
  return r
})
/*
 * Ungebunden (:value + @change) gehört der Text bis zum Speichern dem Feld. Vue schreibt `value` bei jedem Neuzeichnen
 * ins Element, und das passiert oft, ohne dass sich der Wert ändert (z. B. jede Sekunde durch den Countdown im
 * Seitenkopf, der den Slot von PortalPage neu zeichnet). Sonst springt der getippte Text zurück und der Cursor ans
 * Ende (BUG-19). Darum: den Wert des Aufrufers nur übernehmen, wenn er sich wirklich geändert hat, sonst den Stand im Feld.
 */
const el = useTemplateRef<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>('el')
let lastValue = attrs.value
let shown = attrs.value as string | number | undefined
onBeforeUpdate(() => {
  if (controlled) return
  if (attrs.value !== lastValue) {
    lastValue = attrs.value
    shown = attrs.value as string | number | undefined
  }
  else if (el.value) shown = el.value.value
})
const current = () => (controlled ? (model.value ?? '') : shown)
function update(e: Event) {
  if (!controlled) return
  const el = e.target as HTMLInputElement | HTMLSelectElement
  // Bei <select> den gebundenen Wert der Option nehmen (Vue legt ihn als _value ab), damit Zahlen Zahlen bleiben
  const opt = el instanceof HTMLSelectElement ? el.selectedOptions[0] as (HTMLOptionElement & { _value?: string | number | null }) | undefined : undefined
  model.value = opt && '_value' in opt ? opt._value : el.value
}
</script>

<template>
  <select
    v-if="as === 'select'"
    ref="el"
    v-bind="bound"
    :value="current()"
    :class="cls"
    @change="update"
  >
    <slot />
  </select>
  <textarea
    v-else-if="as === 'textarea'"
    ref="el"
    v-bind="bound"
    :value="current()"
    :class="cls"
    @input="update"
  />
  <input
    v-else
    ref="el"
    v-bind="bound"
    :value="current()"
    :class="cls"
    @input="update"
  >
</template>
