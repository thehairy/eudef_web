<script setup lang="ts">
/**
 * Eine einzelne Slot-Bedingung bearbeiten (Spielerzahl, Anzahl in Team, Team(s) voll, bestimmte Slots besetzt).
 * Mit `kinds` steht die Art-Auswahl davor (Teil einer UND/ODER-Kombination). Änderungen gehen als neues Objekt raus.
 */
import type { StoredGroup } from '@eudef/db'
import { groupShortName, slotKey, slotKeyLabel, type SlotCondition, squadLabel } from '@eudef/domain'

const props = defineProps<{
  modelValue: SlotCondition
  groups: StoredGroup[]
  /** Schlüssel des Slots, dessen Bedingung bearbeitet wird („alpha:3“) */
  self: string
  roleName: (id: number) => string
  kinds?: { v: string, l: string }[]
}>()
const emit = defineEmits<{ 'update:modelValue': [SlotCondition] }>()

const c = computed(() => props.modelValue)
const ownGroup = computed(() => props.self.slice(0, props.self.lastIndexOf(':')))
const label = (k: string) => slotKeyLabel(k, props.groups, props.roleName)

/** Vorbelegung beim Wechsel der Art (wie Demo): 15 Spieler gesamt, 7 im eigenen Team, erstes anderes Team voll */
function fresh(k: string): SlotCondition {
  const other = props.groups.find(g => g.key !== ownGroup.value)?.key ?? ownGroup.value
  switch (k) {
    case 'total': return { k: 'total', n: 14 }
    case 'count': return { k: 'count', group: ownGroup.value, n: 6 }
    case 'full': return { k: 'full', teams: [other] }
    case 'E': return { k: 'E' }
    default: return { k: 'slots', slots: [] }
  }
}
const missingTeam = computed(() => c.value.k === 'count' && !props.groups.some(g => g.key === (c.value as { group: string }).group))
const pick = (e: Event) => (e.target as HTMLSelectElement).value

function setN(e: Event) {
  const v = c.value
  if (v.k === 'total' || v.k === 'count') emit('update:modelValue', { ...v, n: Math.max(0, Math.floor(Number((e.target as HTMLInputElement).value) || 1) - 1) })
}
function toggleTeam(key: string) {
  const v = c.value
  if (v.k === 'full') emit('update:modelValue', { k: 'full', teams: v.teams.includes(key) ? v.teams.filter(x => x !== key) : [...v.teams, key] })
}
function addSlot(e: Event) {
  const el = e.target as HTMLSelectElement
  const k = el.value
  el.value = ''
  const v = c.value
  if (k && v.k === 'slots' && !v.slots.includes(k)) emit('update:modelValue', { k: 'slots', slots: [...v.slots, k] })
}
function dropSlot(k: string) {
  const v = c.value
  if (v.k === 'slots') emit('update:modelValue', { k: 'slots', slots: v.slots.filter(x => x !== k) })
}
/** Slot-Auswahl je Team, nach Trupp beschriftet; der eigene Slot und schon gewählte fehlen */
const slotOptions = computed(() => {
  const chosen = new Set(c.value.k === 'slots' ? c.value.slots : [])
  return props.groups.map(g => ({
    key: g.key,
    label: groupShortName(g.name) + (g.mode === 'off' ? ' (aus)' : ''),
    items: g.slots.map((s, i) => ({ k: slotKey(g.key, i), s }))
      .filter(x => x.k !== props.self && !chosen.has(x.k))
      .map(x => ({ k: x.k, l: label(x.k) + (x.s.squadKey ? ` · ${squadLabel(g, x.s.squadKey)}` : '') })),
  })).filter(g => g.items.length)
})
</script>

<template>
  <div class="flex min-w-0 flex-col gap-2">
    <div class="flex min-w-0 flex-wrap items-end gap-2">
      <EuInput
        v-if="kinds"
        as="select"
        size="s"
        class="min-w-0 max-w-full"
        aria-label="Art der Bedingung"
        :value="c.k"
        @change="(e: Event) => emit('update:modelValue', fresh(pick(e)))"
      >
        <option
          v-for="o in kinds"
          :key="o.v"
          :value="o.v"
        >
          {{ o.l }}
        </option>
      </EuInput>
      <EuField
        v-if="c.k === 'count'"
        size="s"
        label="in Team"
        class="min-w-0"
      >
        <EuInput
          as="select"
          size="s"
          :value="c.group"
          @change="(e: Event) => c.k === 'count' && emit('update:modelValue', { ...c, group: pick(e) })"
        >
          <option
            v-if="missingTeam"
            :value="c.group"
          >
            — fehlt —
          </option>
          <option
            v-for="o in groups"
            :key="o.key"
            :value="o.key"
          >
            {{ o.name }}
          </option>
        </EuInput>
      </EuField>
      <EuField
        v-if="c.k === 'total' || c.k === 'count'"
        size="s"
        :label="c.k === 'total' ? 'Offen ab (Spieler gesamt)' : 'Offen ab (Spieler im Team)'"
        class="w-40"
      >
        <EuInput
          size="s"
          type="number"
          min="1"
          :value="c.n + 1"
          @change="setN"
        />
      </EuField>
      <slot name="actions" />
    </div>
    <div
      v-if="c.k === 'full'"
      class="flex flex-wrap gap-x-3 gap-y-1.5"
    >
      <EuCheckLabel
        v-for="o in groups.filter(x => x.key !== ownGroup)"
        :key="o.key"
        :model-value="c.teams.includes(o.key)"
        @update:model-value="toggleTeam(o.key)"
      >
        {{ o.name }} voll
      </EuCheckLabel>
    </div>
    <div
      v-if="c.k === 'slots'"
      class="flex min-w-0 flex-col gap-1.5"
    >
      <span class="text-[12px] text-ink-muted">Offen, sobald alle gewählten Slots besetzt sind:</span>
      <div class="flex min-w-0 flex-wrap items-center gap-1.5">
        <span
          v-for="k in c.slots"
          :key="k"
          class="inline-flex items-center gap-1 rounded-sm border border-line-strong py-0.5 pr-1 pl-2 text-[12px] text-ink"
          data-testid="cond-slot-chip"
        >
          {{ label(k) }}
          <button
            type="button"
            class="cursor-pointer border-0 bg-transparent px-1 text-[14px] leading-none text-ink-muted hover:text-danger-text"
            :aria-label="`${label(k)} entfernen`"
            @click="dropSlot(k)"
          >×</button>
        </span>
        <EuInput
          as="select"
          size="s"
          class="min-w-0 max-w-full"
          aria-label="Slot hinzufügen"
          value=""
          @change="addSlot"
        >
          <option value="">
            + Slot hinzufügen …
          </option>
          <optgroup
            v-for="g in slotOptions"
            :key="g.key"
            :label="g.label"
          >
            <option
              v-for="o in g.items"
              :key="o.k"
              :value="o.k"
            >
              {{ o.l }}
            </option>
          </optgroup>
        </EuInput>
      </div>
    </div>
  </div>
</template>
