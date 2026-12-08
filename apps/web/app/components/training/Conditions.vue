<script setup lang="ts">
/*
 * Ausbildungscenter: Liste von Bedingungen (Stunden, Einsätze, Meilenstein) mit UND/ODER, wie bei den bedingten
 * Freigaben. Genutzt für Ausbildungsregeln und für Skilltree-Meldungen. Bearbeitet die übergebene Liste direkt.
 */
import { type RuleCondition, ruleConditionsText } from '@eudef/domain'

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
      class="flex flex-wrap items-center gap-2"
      :data-testid="`${tid}-condition`"
    >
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
