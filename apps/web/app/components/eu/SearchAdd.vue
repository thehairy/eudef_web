<script setup lang="ts" generic="T extends string | number">
/**
 * Suchfeld „+ … hinzufügen“ mit aufklappender Trefferliste (Combobox). Für lange Auswahllisten neben Chips,
 * wo ein <select> unübersichtlich wird. Die Reihenfolge der Optionen bleibt erhalten, die Suche filtert nur.
 */
const props = defineProps<{ options: readonly { value: T, label: string }[], placeholder: string, label: string, testid?: string }>()
const emit = defineEmits<{ add: [value: T] }>()
const listId = useId()
const query = ref('')
const open = ref(false)
const active = ref(0)
const list = ref<HTMLElement | null>(null)

const norm = (s: string) => s.toLocaleLowerCase('de').normalize('NFD').replace(/\p{Diacritic}/gu, '')
const hits = computed(() => {
  const q = norm(query.value.trim())
  return q ? props.options.filter(o => norm(o.label).includes(q)) : props.options
})
watch(hits, () => {
  active.value = 0
})

function pick(o: { value: T } | undefined) {
  if (!o) return
  emit('add', o.value)
  query.value = ''
  active.value = 0
}
function move(step: number) {
  open.value = true
  if (!hits.value.length) return
  active.value = (active.value + step + hits.value.length) % hits.value.length
  nextTick(() => list.value?.children[active.value]?.scrollIntoView({ block: 'nearest' }))
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'ArrowDown') move(1)
  else if (e.key === 'ArrowUp') move(-1)
  else if (e.key === 'Enter') {
    // Enter darf das umgebende Formular nicht absenden, solange die Liste offen ist
    if (open.value && hits.value.length) {
      e.preventDefault()
      pick(hits.value[active.value])
    }
  }
  else if (e.key === 'Escape') open.value = false
}
</script>

<template>
  <div class="relative w-56 max-w-full">
    <EuInput
      v-model="query"
      role="combobox"
      autocomplete="off"
      :aria-label="label"
      :aria-expanded="open"
      :aria-controls="listId"
      :aria-activedescendant="open && hits.length ? `${listId}-${active}` : undefined"
      :placeholder="placeholder"
      class="w-full"
      :data-testid="testid"
      @focus="open = true"
      @click="open = true"
      @input="open = true"
      @blur="open = false"
      @keydown="onKey"
    />
    <ul
      v-show="open"
      :id="listId"
      ref="list"
      role="listbox"
      :aria-label="label"
      class="absolute top-full left-0 z-30 mt-1 max-h-72 w-full min-w-56 overflow-y-auto rounded-md border border-line-control bg-surface-100 py-1 text-[13px] text-ink shadow-lg"
    >
      <li
        v-for="(o, i) in hits"
        :id="`${listId}-${i}`"
        :key="String(o.value)"
        role="option"
        :aria-selected="i === active"
        class="cursor-pointer px-2.5 py-1.5"
        :class="i === active ? 'bg-surface-300' : 'hover:bg-surface-200'"
        @mousedown.prevent="pick(o)"
        @mousemove="active = i"
      >
        {{ o.label }}
      </li>
      <li
        v-if="!hits.length"
        class="px-2.5 py-1.5 text-ink-dim"
      >
        Keine Treffer
      </li>
    </ul>
  </div>
</template>
