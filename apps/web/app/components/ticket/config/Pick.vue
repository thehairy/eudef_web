<script setup lang="ts" generic="T extends string | number">
/**
 * Kompakte Mehrfachauswahl für Tabellenzellen: gewählte Einträge als Chips mit ×, dahinter „+ …“ mit den übrigen.
 * Wie <EuChipSelect>, nur ohne sichtbare Beschriftung darüber (die steht im Spaltenkopf).
 */
const props = defineProps<{ options: readonly { value: T, label: string }[], label: string, add: string, empty?: string, max?: number }>()
const model = defineModel<T[]>({ required: true })

const labelOf = (v: T) => props.options.find(o => o.value === v)?.label ?? String(v)
const rest = computed(() => props.options.filter(o => !model.value.includes(o.value)))
function onAdd(e: Event) {
  const el = e.target as HTMLSelectElement
  const opt = props.options.find(o => String(o.value) === el.value)
  el.value = ''
  if (opt && !model.value.includes(opt.value)) model.value = [...model.value, opt.value]
}
</script>

<template>
  <span
    class="flex flex-wrap items-center gap-1.5"
    role="group"
    :aria-label="label"
  >
    <span
      v-if="!model.length && empty"
      class="text-[12px] text-ink-dim"
    >{{ empty }}</span>
    <span
      v-for="v in model"
      :key="String(v)"
      class="inline-flex min-h-7 items-center gap-1.5 rounded-xs border border-line-strong bg-bg py-0.5 pr-1 pl-2 text-[12px] whitespace-nowrap text-ink-soft"
    >
      {{ labelOf(v) }}
      <button
        type="button"
        class="cursor-pointer border-0 bg-transparent px-1 text-ink-dim hover:text-danger-text"
        :aria-label="`${labelOf(v)} entfernen`"
        @click="model = model.filter(x => x !== v)"
      >×</button>
    </span>
    <EuInput
      v-if="rest.length && (!max || model.length < max)"
      value=""
      as="select"
      size="s"
      class="w-auto max-w-[200px] text-[12px]"
      :aria-label="`${label}: ${add}`"
      @change="onAdd"
    >
      <option value="">
        + {{ add }}
      </option>
      <option
        v-for="o in rest"
        :key="String(o.value)"
        :value="String(o.value)"
      >
        {{ o.label }}
      </option>
    </EuInput>
  </span>
</template>
