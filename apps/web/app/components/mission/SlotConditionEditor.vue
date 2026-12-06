<script setup lang="ts">
/**
 * Bedingung eines Slots im Slotlisten-Editor (wie Demo „Bedingung“): keine, bei Bedarf, Spielerzahl, Anzahl in Team,
 * Team(s) voll, bestimmte Slots besetzt, keine Einsteigerslots mehr frei oder mehrere Bedingungen mit UND/ODER.
 * Darunter die Vorschau des Textes am Slot und Hinweise (leere Auswahl, gelöschte Bezüge, gegenseitiges Warten).
 */
import type { StoredGroup } from '@eudef/db'
import { conditionLabel, conditionProblems, type SlotCondition } from '@eudef/domain'

const model = defineModel<SlotCondition | null>({ required: true })
const props = defineProps<{
  groups: StoredGroup[]
  self: string
  roleName: (id: number) => string
}>()

const KINDS = [
  { v: '', l: 'Keine – immer offen' },
  { v: 'wb', l: 'Bei Bedarf (Zeus gibt frei)' },
  { v: 'total', l: 'Ab Spielerzahl gesamt' },
  { v: 'count', l: 'Ab Anzahl in Team' },
  { v: 'full', l: 'Wenn Team(s) voll' },
  { v: 'slots', l: 'Wenn bestimmte Slots besetzt' },
  { v: 'E', l: 'Wenn keine Einsteigerslots mehr frei' },
  { v: 'multi', l: 'Mehrere Bedingungen (UND / ODER)' },
]
const PART_KINDS = [
  { v: 'slots', l: 'Slots besetzt' },
  { v: 'total', l: 'Spielerzahl gesamt' },
  { v: 'count', l: 'Anzahl in Team' },
  { v: 'full', l: 'Team(s) voll' },
  { v: 'E', l: 'Einsteigerslots belegt' },
]

const ownGroup = computed(() => props.self.slice(0, props.self.lastIndexOf(':')))
function setKind(e: Event) {
  const k = (e.target as HTMLSelectElement).value
  const cur = model.value
  const other = props.groups.find(g => g.key !== ownGroup.value)?.key ?? ownGroup.value
  const next: Record<string, SlotCondition | null> = {
    wb: { k: 'wb' },
    E: { k: 'E' },
    total: { k: 'total', n: 14 },
    count: { k: 'count', group: ownGroup.value, n: 6 },
    full: { k: 'full', teams: [other] },
    slots: { k: 'slots', slots: [] },
    // Wie Demo: die bisherige Bedingung wird der erste Teil der Kombination
    multi: { k: 'multi', op: 'and', parts: cur && cur.k !== 'wb' && cur.k !== 'multi' ? [cur] : [{ k: 'slots', slots: [] }] },
  }
  model.value = next[k] ?? null
}
const multi = computed(() => (model.value?.k === 'multi' ? model.value : null))
function setOp(op: 'and' | 'or') {
  if (multi.value) model.value = { ...multi.value, op }
}
function setPart(j: number, p: SlotCondition | null) {
  if (!multi.value) return
  const parts = [...multi.value.parts]
  if (p) parts[j] = p
  else parts.splice(j, 1)
  model.value = { ...multi.value, parts }
}
function addPart() {
  if (multi.value) model.value = { ...multi.value, parts: [...multi.value.parts, { k: 'slots', slots: [] }] }
}
const preview = computed(() => conditionLabel(model.value, props.groups, props.roleName) || 'immer offen')
const problems = computed(() => conditionProblems(model.value, props.self, props.groups, props.roleName))
</script>

<template>
  <div
    class="flex min-w-0 flex-col gap-2"
    data-testid="slot-condition"
  >
    <EuField
      size="s"
      label="Bedingung"
    >
      <EuInput
        as="select"
        size="s"
        :value="model?.k ?? ''"
        @change="setKind"
      >
        <option
          v-for="o in KINDS"
          :key="o.v"
          :value="o.v"
        >
          {{ o.l }}
        </option>
      </EuInput>
    </EuField>
    <MissionConditionPart
      v-if="model && model.k !== 'multi' && model.k !== 'wb' && model.k !== 'E'"
      :model-value="model"
      :groups="groups"
      :self="self"
      :role-name="roleName"
      @update:model-value="(c: SlotCondition) => (model = c)"
    />
    <div
      v-if="multi"
      class="flex min-w-0 flex-col gap-2 rounded-md border border-line p-3"
    >
      <div
        role="group"
        aria-label="Verknüpfung"
        class="flex flex-wrap items-center gap-1.5"
      >
        <span class="mr-1 text-[12px] text-ink-muted">Verknüpfung</span>
        <EuButton
          size="s"
          :aria-pressed="multi.op === 'and'"
          @click="setOp('and')"
        >
          UND – alle
        </EuButton>
        <EuButton
          size="s"
          :aria-pressed="multi.op === 'or'"
          @click="setOp('or')"
        >
          ODER – eine reicht
        </EuButton>
      </div>
      <div
        v-for="(p, j) in multi.parts"
        :key="j"
        class="flex min-w-0 flex-col gap-1.5 border-t border-line pt-2"
        data-testid="cond-part"
      >
        <span
          v-if="j > 0"
          class="font-mono text-[11px] text-accent-text"
        >{{ multi.op === 'or' ? 'ODER' : 'UND' }}</span>
        <MissionConditionPart
          :model-value="p"
          :groups="groups"
          :self="self"
          :role-name="roleName"
          :kinds="PART_KINDS"
          @update:model-value="(c: SlotCondition) => setPart(j, c)"
        >
          <template #actions>
            <EuButton
              size="s"
              variant="ghost"
              class="ml-auto text-danger-text"
              aria-label="Bedingung entfernen"
              @click="setPart(j, null)"
            >
              Entfernen
            </EuButton>
          </template>
        </MissionConditionPart>
      </div>
      <EuButton
        size="s"
        variant="accent"
        class="self-start"
        @click="addPart"
      >
        + Bedingung
      </EuButton>
    </div>
    <p class="m-0 font-mono text-[11px] text-ink-muted">
      BEDINGUNG: <span class="text-accent-text">{{ preview }}</span>
    </p>
    <EuNotice
      v-if="problems.length"
      variant="warn"
      as="ul"
      class="flex list-none flex-col gap-0.5"
      data-testid="cond-problems"
    >
      <li
        v-for="t in problems"
        :key="t"
      >
        {{ t }}
      </li>
    </EuNotice>
  </div>
</template>
