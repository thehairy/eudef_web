<script setup lang="ts" generic="T extends string | number">
/**
 * Mehrfachauswahl als Chips (wie „Zusätzliche DLCs“ in der Missionserstellung): gewählte Einträge als Chips mit ×,
 * daneben eine Auswahlliste „+ … hinzufügen“ mit den übrigen Einträgen.
 */
const props = defineProps<{ label: string, options: readonly { value: T, label: string }[], add: string, empty?: string, testid?: string }>()
const model = defineModel<T[]>({ required: true })
const id = useId()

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
  <div
    class="flex flex-col gap-1.5 text-[13px] text-ink-muted"
    role="group"
    :aria-labelledby="id"
  >
    <span :id="id">{{ label }}</span>
    <div
      class="flex flex-wrap items-center gap-2"
      :data-testid="testid"
    >
      <span
        v-if="!model.length && empty"
        class="text-[13px] text-ink-dim"
      >{{ empty }}</span>
      <span
        v-for="v in model"
        :key="String(v)"
        class="inline-flex min-h-9 items-center gap-2.5 rounded-sm border border-line-control bg-bg px-2.5 font-mono text-[12px] text-rule-text"
      >
        {{ labelOf(v) }}
        <button
          type="button"
          class="cursor-pointer border-0 bg-transparent p-0 text-[13px] text-danger-text"
          :aria-label="`${labelOf(v)} entfernen`"
          @click="model = model.filter(x => x !== v)"
        >×</button>
      </span>
      <EuInput
        v-if="rest.length"
        value=""
        as="select"
        class="w-56"
        :aria-label="add"
        @change="onAdd"
      >
        <option value="">
          + {{ add }} …
        </option>
        <option
          v-for="o in rest"
          :key="String(o.value)"
          :value="String(o.value)"
        >
          {{ o.label }}
        </option>
      </EuInput>
    </div>
  </div>
</template>
