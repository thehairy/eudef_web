<script setup lang="ts">
/**
 * Kartenauswahl mit Bild (Mission erstellen, Event-Details): Karten alphabetisch, je mit Kartenbild bzw. Motiv,
 * Suche ab vielen Karten, zuletzt „Andere Karte (Freitext) …“. Wert wie beim früheren <select>:
 * '' = keine, '<id>' = Katalogkarte, '__free' = Freitext.
 */
interface MapOption { id: number, name: string, biome?: string | null, image?: string | null }

const model = defineModel<string>({ required: true })
const props = defineProps<{ maps: MapOption[], labelledby?: string }>()

const FREE = '__free'
const open = ref(false)
const query = ref('')
const active = ref(0)
const root = ref<HTMLElement>()
const panel = ref<HTMLElement>()
const list = ref<HTMLElement>()
const uid = useId()

const selected = computed(() => props.maps.find(m => String(m.id) === model.value))
const filtered = computed(() => {
  const q = query.value.trim().toLocaleLowerCase('de')
  return q ? props.maps.filter(m => m.name.toLocaleLowerCase('de').includes(q)) : props.maps
})
/* Freitext bleibt immer als letzte Option wählbar */
const options = computed(() => [...filtered.value.map(m => ({ value: String(m.id), map: m as MapOption | null })), { value: FREE, map: null }])
const showSearch = computed(() => props.maps.length > 8)

async function toggle(to = !open.value) {
  open.value = to
  if (!to) return
  query.value = ''
  active.value = Math.max(0, options.value.findIndex(o => o.value === model.value))
  await nextTick()
  if (showSearch.value) panel.value?.querySelector('input')?.focus()
  else list.value?.focus()
  scrollActive()
}
function pick(value: string) {
  model.value = value
  open.value = false
}
function scrollActive() {
  nextTick(() => list.value?.querySelector<HTMLElement>(`[data-index="${active.value}"]`)?.scrollIntoView({ block: 'nearest' }))
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault()
    const n = options.value.length
    active.value = (active.value + (e.key === 'ArrowDown' ? 1 : -1) + n) % n
    scrollActive()
  }
  else if (e.key === 'Enter') {
    e.preventDefault()
    const o = options.value[active.value]
    if (o) pick(o.value)
  }
  else if (e.key === 'Escape') {
    e.preventDefault()
    open.value = false
  }
}
watch(query, () => (active.value = 0))
function outside(e: PointerEvent) {
  if (open.value && root.value && !root.value.contains(e.target as Node)) open.value = false
}
onMounted(() => document.addEventListener('pointerdown', outside))
onBeforeUnmount(() => document.removeEventListener('pointerdown', outside))
</script>

<template>
  <div
    ref="root"
    class="relative"
  >
    <button
      type="button"
      class="box-border flex min-h-10 w-full items-center gap-2.5 rounded-md border border-line-control bg-bg py-1 pr-2.5 pl-1 text-left font-sans text-[14px] text-ink"
      aria-haspopup="listbox"
      :aria-expanded="open"
      :aria-controls="`${uid}-list`"
      :aria-labelledby="labelledby"
      data-testid="mission-map"
      @click="toggle()"
      @keydown.down.prevent="toggle(true)"
    >
      <EuMapArt
        v-if="selected"
        :name="selected.name"
        :biome="selected.biome"
        :image="selected.image"
        :width="128"
        :height="64"
        class="h-8 w-16! shrink-0 rounded-xs"
      />
      <span
        v-else
        class="h-8 w-16 shrink-0 rounded-xs border border-dashed border-line"
      />
      <span
        class="min-w-0 flex-1 truncate"
        :class="selected ? '' : 'text-ink-dim'"
      >
        {{ selected?.name ?? (model === FREE ? 'Andere Karte (Freitext)' : 'Karte wählen …') }}
      </span>
      <span
        class="text-[11px] text-ink-muted"
        aria-hidden="true"
      ><EuGlyph name="chevron-down" /></span>
    </button>

    <div
      v-if="open"
      ref="panel"
      class="absolute inset-x-0 top-full z-30 mt-1 overflow-hidden rounded-md border border-line-control bg-surface-200 shadow-[0_12px_32px_rgba(0,0,0,0.45)]"
      @keydown="onKey"
    >
      <div
        v-if="showSearch"
        class="border-b border-line p-2"
      >
        <EuInput
          v-model="query"
          size="s"
          class="w-full"
          placeholder="Karte suchen …"
          aria-label="Karte suchen"
          :aria-activedescendant="`${uid}-opt-${active}`"
          :aria-controls="`${uid}-list`"
        />
      </div>
      <ul
        :id="`${uid}-list`"
        ref="list"
        role="listbox"
        tabindex="-1"
        :aria-labelledby="labelledby"
        :aria-activedescendant="`${uid}-opt-${active}`"
        class="m-0 max-h-80 list-none overflow-y-auto p-1 outline-none"
      >
        <li
          v-if="!filtered.length"
          class="px-2 py-2 text-[13px] text-ink-muted"
          role="presentation"
        >
          Keine Karte gefunden.
        </li>
        <li
          v-for="(o, i) in options"
          :id="`${uid}-opt-${i}`"
          :key="o.value"
          role="option"
          :aria-selected="o.value === model"
          :data-index="i"
          class="flex cursor-pointer items-center gap-3 rounded-sm px-2 py-1.5 text-[14px]"
          :class="[i === active ? 'bg-surface-300' : '', o.value === model ? 'font-semibold text-ink' : 'text-ink-soft', o.map || !filtered.length ? '' : 'mt-1 border-t border-line']"
          @pointerenter="active = i"
          @click="pick(o.value)"
        >
          <EuMapArt
            v-if="o.map"
            :name="o.map.name"
            :biome="o.map.biome"
            :image="o.map.image"
            :width="192"
            :height="96"
            class="h-10 w-20! shrink-0 rounded-xs"
          />
          <span class="min-w-0 flex-1 truncate">{{ o.map?.name ?? 'Andere Karte (Freitext) …' }}</span>
          <span
            v-if="o.value === model"
            class="text-[12px] text-accent-text"
            aria-hidden="true"
          ><EuGlyph name="check" /></span>
        </li>
      </ul>
    </div>
  </div>
</template>
