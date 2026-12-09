<script setup lang="ts" generic="T extends string">
/** Unterstrich-Reiter (Tabs im Design System) für Bereiche einer Seite; aktiver Reiter mit 2px accent-Linie. */
const props = withDefaults(defineProps<{ items: readonly { key: T, label: string, num?: string }[], label: string, testidPrefix?: string, presence?: boolean }>(), { testidPrefix: undefined, presence: true })
const model = defineModel<T>({ required: true })

/* Entwicklerportal › 11 Im Portal: gewählten Reiter für den Herzschlag anmelden (nur im Browser) */
if (import.meta.client && props.presence) {
  const tabs = usePresenceTabs()
  const id = useId() ?? String(Math.random())
  const current = () => presenceTabLabel(props.items.find(t => t.key === model.value))
  tabs.value = [...tabs.value, { id, label: current() }]
  watch(current, (label) => {
    tabs.value = tabs.value.map(t => (t.id === id ? { id, label } : t))
  })
  onBeforeUnmount(() => {
    tabs.value = tabs.value.filter(t => t.id !== id)
  })
}
</script>

<template>
  <div
    role="tablist"
    :aria-label="label"
    class="flex flex-wrap border-b border-line"
  >
    <button
      v-for="t in items"
      :key="t.key"
      type="button"
      role="tab"
      :aria-selected="model === t.key"
      :data-testid="testidPrefix ? `${testidPrefix}${t.key}` : undefined"
      class="-mb-px min-h-12 cursor-pointer border-0 border-b-2 border-transparent bg-transparent px-3 sm:px-4.5 text-[14px] font-semibold text-ink-muted aria-selected:border-accent aria-selected:text-ink"
      @click="model = t.key"
    >
      <span
        v-if="t.num"
        class="mr-2 font-mono text-[11px] text-ink-dim"
      >{{ t.num }}</span>{{ t.label }}
    </button>
  </div>
</template>
