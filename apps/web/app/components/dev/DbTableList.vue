<script setup lang="ts">
/*
 * Entwicklerportal › 06 Datenbank: Tabellenliste mit Suche, gruppiert nach Bereich (Schema-Datei im Code). Bereiche
 * sind eingeklappt; der Bereich der gewählten Tabelle und alle Treffer einer Suche sind offen.
 */
import type { DbTableInfo } from '../../../server/lib/db-console'

const props = defineProps<{ tables: readonly DbTableInfo[], selected: string | null }>()
const emit = defineEmits<{ select: [name: string] }>()

const q = ref('')
const open = ref(new Set<string>())
const groups = computed(() => {
  const needle = q.value.trim().toLowerCase()
  const list = needle ? props.tables.filter(t => t.name.includes(needle) || t.area.toLowerCase().includes(needle)) : props.tables
  const by = new Map<string, DbTableInfo[]>()
  for (const t of list) by.set(t.area, [...(by.get(t.area) ?? []), t])
  return [...by].sort(([a], [b]) => (a === 'Sonstiges' ? 1 : b === 'Sonstiges' ? -1 : a.localeCompare(b, 'de')))
})
const selectedArea = computed(() => props.tables.find(t => t.name === props.selected)?.area ?? null)
const isOpen = (area: string) => !!q.value.trim() || open.value.has(area) || area === selectedArea.value
function toggle(area: string) {
  const next = new Set(open.value)
  if (isOpen(area) && area !== selectedArea.value) next.delete(area)
  else next.add(area)
  open.value = next
}
const fmtRows = (n: number) => n.toLocaleString('de-DE')
</script>

<template>
  <div class="flex min-w-0 flex-col gap-2">
    <EuInput
      v-model="q"
      size="s"
      placeholder="Tabelle suchen"
      aria-label="Tabelle suchen"
      data-testid="db-table-search"
    />
    <p class="m-0 text-[12px] text-ink-muted">
      {{ tables.length }} Tabellen · nach Bereich
    </p>
    <EuCard class="max-h-[70vh] overflow-y-auto">
      <div
        v-for="[area, list] in groups"
        :key="area"
        class="border-b border-line last:border-b-0"
      >
        <button
          type="button"
          class="flex w-full cursor-pointer items-center gap-2 border-0 bg-transparent px-3 py-2 text-left font-mono text-[11px] tracking-[0.1em] text-ink-muted uppercase"
          :aria-expanded="isOpen(area)"
          data-testid="db-area"
          @click="toggle(area)"
        >
          <span class="w-2"><EuGlyph :name="isOpen(area) ? 'chevron-down' : 'chevron-right'" /></span>
          <span class="flex-1">{{ area }}</span>
          <span class="text-ink-dim">{{ list.length }}</span>
        </button>
        <ul
          v-if="isOpen(area)"
          class="m-0 list-none p-0 pb-1"
        >
          <li
            v-for="t in list"
            :key="t.name"
          >
            <button
              type="button"
              class="flex w-full cursor-pointer items-center gap-2 border-0 border-l-2 bg-transparent py-1.5 pr-3 pl-6 text-left font-mono text-[12.5px]"
              :class="t.name === selected ? 'border-accent bg-accent-soft text-ink' : 'border-transparent text-ink-soft hover:text-ink'"
              :aria-current="t.name === selected ? 'true' : undefined"
              :data-table="t.name"
              data-testid="db-table-item"
              @click="emit('select', t.name)"
            >
              <span class="min-w-0 flex-1 truncate">{{ t.name }}</span>
              <span
                v-if="t.protected"
                class="text-[10px] text-ink-dim"
                title="hat geschützte Spalten"
              ><EuGlyph name="lock" /></span>
              <span class="text-[11px] text-ink-dim">{{ fmtRows(t.rows) }}</span>
            </button>
          </li>
        </ul>
      </div>
      <p
        v-if="!groups.length"
        class="m-0 p-4 text-[13px] text-ink-muted"
      >
        Keine Tabelle gefunden.
      </p>
    </EuCard>
  </div>
</template>
