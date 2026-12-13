<script setup lang="ts">
/*
 * Ausbildungscenter: Liste von Bedingungen (Stunden, Einsätze, Meilenstein) mit UND/ODER, wie bei den bedingten
 * Freigaben. Genutzt für Ausbildungsregeln und für Skilltree-Meldungen. Bearbeitet die übergebene Liste direkt.
 * Reihenfolge per ▲▼ oder Ziehen am Griff; die Verknüpfungen UND/ODER bleiben dabei an ihrer Position (moveCondition).
 */
import { moveCondition, type RuleCondition, ruleConditionsText } from '@eudef/domain'

interface Area { id: number, name: string }
interface Role { id: number, name: string, areaId: number, disabled: boolean }
interface Milestone { id: number, name: string, areaId: number }

const props = defineProps<{
  areas: Area[]
  roles: Role[]
  milestones: Milestone[]
  /** Bereich für die Vorbelegung neuer Bedingungen */
  areaId: number | null
  /** Rolle, die als Bedingungsrolle nicht vorbelegt wird (Zielrolle der Regel) */
  excludeRoleId?: number | null
  /** Präfix der Test-IDs (tc = Ausbildungsregel) */
  testid?: string
}>()
const list = defineModel<RuleCondition[]>({ required: true })

const toast = useToast()
const tid = computed(() => props.testid ?? 'tc')
const KINDS = [
  { key: 'roleHours', label: 'Spielzeit in Rolle' },
  { key: 'roleEvents', label: 'Einsätze in Rolle' },
  { key: 'operation', label: 'Einsatzzeit im Bereich' },
  { key: 'training', label: 'Ausbildungszeit im Bereich' },
  { key: 'areaEvents', label: 'Einsätze im Bereich' },
  { key: 'milestone', label: 'Meilenstein' },
] as const
type KindKey = (typeof KINDS)[number]['key']
const kindOf = (c: RuleCondition): KindKey => c.kind === 'areaHours' ? c.type : c.kind
const activeRoles = computed(() => props.roles.filter(r => !r.disabled))
const rolesByArea = computed(() => props.areas.map(a => ({ ...a, items: activeRoles.value.filter(r => r.areaId === a.id).sort((x, y) => x.name.localeCompare(y.name, 'de')) })).filter(a => a.items.length))
const milestonesByArea = computed(() => props.areas.map(a => ({ ...a, items: props.milestones.filter(m => m.areaId === a.id) })).filter(a => a.items.length))
const roleName = (id: number) => props.roles.find(r => r.id === id)?.name ?? 'Unbekannte Rolle'
const areaName = (id: number) => props.areas.find(a => a.id === id)?.name ?? 'Unbekannter Bereich'
const milestoneName = (id: number) => props.milestones.find(m => m.id === id)?.name ?? 'Unbekannter Meilenstein'
const ORD = 'flex h-3.5 w-5 cursor-pointer items-center justify-center border-0 bg-transparent p-0 text-[11px] text-ink-dim hover:text-ink disabled:cursor-not-allowed disabled:opacity-30'
const labels = { role: roleName, area: areaName, milestone: milestoneName }
const summary = computed(() => (list.value.length ? `Wenn ${ruleConditionsText(list.value, labels)}` : 'Noch keine Bedingung.'))

/** Neue Bedingung bzw. Art wechseln: sinnvolle Vorbelegung aus dem Bereich */
function defaultCondition(kind: KindKey): RuleCondition | null {
  const areaId = props.areaId ?? props.areas[0]?.id
  if (kind === 'roleHours' || kind === 'roleEvents') {
    const same = activeRoles.value.filter(r => r.areaId === areaId && r.id !== props.excludeRoleId)
    const roleId = (same[0] ?? activeRoles.value.find(r => r.id !== props.excludeRoleId))?.id
    if (!roleId) return null
    return kind === 'roleHours' ? { kind: 'roleHours', roleId, hours: 10 } : { kind: 'roleEvents', roleId, count: 1 }
  }
  if (kind === 'milestone') {
    const m = props.milestones.find(x => x.areaId === areaId) ?? props.milestones[0]
    if (!m) {
      toast.add({ title: 'Erst einen Meilenstein anlegen (oben im Bereich).', color: 'warning' })
      return null
    }
    return { kind: 'milestone', milestoneId: m.id }
  }
  if (kind === 'areaEvents') return areaId ? { kind: 'areaEvents', areaId, count: 1 } : null
  return areaId ? { kind: 'areaHours', areaId, type: kind, hours: 10 } : null
}
function setKind(i: number, kind: KindKey) {
  const c = defaultCondition(kind)
  // Verknüpfung (UND/ODER) zur vorigen Bedingung bleibt
  if (c) list.value.splice(i, 1, list.value[i]?.or ? { ...c, or: true } : c)
}
function add() {
  const c = defaultCondition('operation')
  if (c) list.value.push(c)
}
/** Verschieben: ▲▼ oder Ziehen am Griff (nur Maus) */
function move(from: number, to: number) {
  if (to < 0 || to >= list.value.length || from === to) return
  list.value = moveCondition(list.value, from, to)
}
const dragFrom = ref<number | null>(null)
const dragOver = ref<number | null>(null)
function onDragStart(e: DragEvent, i: number) {
  dragFrom.value = i
  if (!e.dataTransfer) return
  e.dataTransfer.effectAllowed = 'move'
  e.dataTransfer.setData('text/plain', String(i))
  const row = (e.target as HTMLElement).closest('[data-condition-row]')
  if (row) e.dataTransfer.setDragImage(row, 16, 16)
}
function onDragOver(e: DragEvent, i: number) {
  if (dragFrom.value === null) return
  e.preventDefault()
  if (e.dataTransfer) e.dataTransfer.dropEffect = 'move'
  dragOver.value = i
}
function onDrop(i: number) {
  if (dragFrom.value !== null) move(dragFrom.value, i)
  onDragEnd()
}
function onDragEnd() {
  dragFrom.value = null
  dragOver.value = null
}
function setAmount(c: RuleCondition, e: Event) {
  const raw = (e.target as HTMLInputElement).value.replace(',', '.')
  const v = Number(raw)
  if (c.kind === 'roleEvents' || c.kind === 'areaEvents') {
    c.count = Number.isInteger(v) && v > 0 ? v : c.count
    return
  }
  if (c.kind === 'milestone') return
  c.hours = Number.isFinite(v) && v > 0 ? Math.round(v * 100) / 100 : c.hours
}
</script>

<template>
  <div class="flex flex-col gap-2">
    <div
      v-for="(c, ci) in list"
      :key="ci"
      class="flex flex-wrap items-center gap-2 rounded-sm"
      :class="[dragFrom === ci && 'opacity-50', dragOver === ci && dragFrom !== ci && 'outline-1 outline-dashed outline-accent']"
      data-condition-row
      :data-testid="`${tid}-condition`"
      @dragover="onDragOver($event, ci)"
      @dragleave="dragOver === ci && (dragOver = null)"
      @drop.prevent="onDrop(ci)"
    >
      <span
        v-if="list.length > 1"
        class="flex items-center gap-0.5"
      >
        <span
          class="cursor-grab px-0.5 text-ink-dim hover:text-ink max-sm:hidden"
          draggable="true"
          title="Ziehen, um die Reihenfolge zu ändern"
          aria-hidden="true"
          @dragstart="onDragStart($event, ci)"
          @dragend="onDragEnd"
        ><EuGlyph name="grip" /></span>
        <span class="flex flex-col">
          <button
            type="button"
            :class="ORD"
            :disabled="ci === 0"
            :aria-label="`Bedingung ${ci + 1} nach oben`"
            :data-testid="`${tid}-condition-up`"
            @click="move(ci, ci - 1)"
          ><EuGlyph name="chevron-up" /></button>
          <button
            type="button"
            :class="ORD"
            :disabled="ci === list.length - 1"
            :aria-label="`Bedingung ${ci + 1} nach unten`"
            :data-testid="`${tid}-condition-down`"
            @click="move(ci, ci + 1)"
          ><EuGlyph name="chevron-down" /></button>
        </span>
      </span>
      <span
        v-if="ci === 0"
        class="w-14 text-center font-mono text-[11px] text-ink-dim"
      >WENN</span>
      <EuButton
        v-else
        size="s"
        class="w-14 font-mono text-[11px]"
        :aria-label="`Verknüpfung vor Bedingung ${ci + 1}: ${c.or ? 'ODER' : 'UND'} (umschalten)`"
        :aria-pressed="!!c.or"
        :data-testid="`${tid}-condition-join`"
        @click="c.or = !c.or"
      >
        {{ c.or ? 'ODER' : 'UND' }}
      </EuButton>
      <EuInput
        as="select"
        size="s"
        class="w-52"
        :value="kindOf(c)"
        aria-label="Art der Bedingung"
        :data-testid="`${tid}-condition-kind`"
        @change="setKind(ci, ($event.target as HTMLSelectElement).value as KindKey)"
      >
        <option
          v-for="k in KINDS"
          :key="k.key"
          :value="k.key"
        >
          {{ k.label }}
        </option>
      </EuInput>
      <template v-if="c.kind !== 'milestone'">
        <span class="text-[13px] text-ink-soft">mind.</span>
        <EuInput
          size="s"
          class="w-20 text-right"
          inputmode="decimal"
          :value="c.kind === 'roleEvents' || c.kind === 'areaEvents' ? String(c.count) : String(c.hours).replace('.', ',')"
          :aria-label="c.kind === 'roleEvents' || c.kind === 'areaEvents' ? 'Anzahl Einsätze' : 'Stunden'"
          :data-testid="`${tid}-condition-amount`"
          @change="setAmount(c, $event)"
        />
        <span class="text-[13px] text-ink-soft">{{ c.kind === 'roleEvents' ? (c.count === 1 ? 'Einsatz als' : 'Einsätze als') : c.kind === 'areaEvents' ? (c.count === 1 ? 'Einsatz in' : 'Einsätze in') : c.kind === 'roleHours' ? 'h als' : 'h in' }}</span>
      </template>
      <EuInput
        v-if="c.kind === 'roleHours' || c.kind === 'roleEvents'"
        v-model="c.roleId"
        as="select"
        size="s"
        class="w-56 max-w-full"
        aria-label="Rolle"
        :data-testid="`${tid}-condition-role`"
      >
        <optgroup
          v-for="ga in rolesByArea"
          :key="ga.id"
          :label="ga.name"
        >
          <option
            v-for="ro in ga.items"
            :key="ro.id"
            :value="ro.id"
          >
            {{ ro.name }}
          </option>
        </optgroup>
      </EuInput>
      <EuInput
        v-else-if="c.kind === 'areaHours' || c.kind === 'areaEvents'"
        v-model="c.areaId"
        as="select"
        size="s"
        class="w-56 max-w-full"
        aria-label="Bereich"
      >
        <option
          v-for="a in areas"
          :key="a.id"
          :value="a.id"
        >
          {{ a.name }}
        </option>
      </EuInput>
      <EuInput
        v-else
        v-model="c.milestoneId"
        as="select"
        size="s"
        class="w-72 max-w-full"
        aria-label="Meilenstein"
      >
        <optgroup
          v-for="ga in milestonesByArea"
          :key="ga.id"
          :label="ga.name"
        >
          <option
            v-for="m in ga.items"
            :key="m.id"
            :value="m.id"
          >
            {{ m.name }}
          </option>
        </optgroup>
      </EuInput>
      <EuButton
        size="s"
        variant="ghost"
        :aria-label="`Bedingung ${ci + 1} entfernen`"
        @click="list.splice(ci, 1)"
      >
        <EuGlyph name="x" />
      </EuButton>
    </div>
    <div class="flex flex-wrap items-center gap-2">
      <EuButton
        size="s"
        variant="accent"
        :data-testid="`${tid}-condition-add`"
        @click="add"
      >
        + Bedingung
      </EuButton>
      <span class="text-[12px] text-ink-muted">{{ summary }}</span>
    </div>
  </div>
</template>
