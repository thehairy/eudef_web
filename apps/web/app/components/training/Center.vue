<script setup lang="ts">
/*
 * Rollen & Bereiche, Reiter „Ausbildungscenter“: je Bereich (einklappbar) die Meilensteine und die Rollen mit den Bedingungen,
 * unter denen sie freigeschaltet werden. Meilensteine pflegt man hier; abgehakt werden sie im Profil (Reiter
 * „Ausbildungen“).
 */
import { type RuleCondition, ruleConditionsText, unlockRuleText, type UnlockCode } from '@eudef/domain'
import { apiError } from '~/utils/format'

interface Area { id: number, code: string, name: string, color: string }
interface Role { id: number, name: string, areaId: number, disabled: boolean, baseUnlock: boolean, lockedAll: boolean }
interface Rule { id?: number, ifRoleId: number | null, ifLevels: UnlockCode[], rankIds: number[], rankMode: 'and' | 'or', thenRoleIds: number[], thenLevel: UnlockCode, conditions: RuleCondition[] }
interface Rank { id: number, name: string }

const props = defineProps<{ areas: Area[], roles: Role[], rules: Rule[], ranks: Rank[], version: string }>()
const emit = defineEmits<{ editRules: [], saved: [] }>()

const toast = useToast()
const { data, refresh } = await useFetch('/api/admin/milestones')
const busy = ref<number | string | null>(null)
async function send(body: Record<string, unknown>, ok: string | null, key: number | string) {
  busy.value = key
  try {
    await $fetch('/api/admin/milestones', { method: 'POST', body })
    if (ok) toast.add({ title: ok, color: 'success' })
    return true
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
    return false
  }
  finally {
    busy.value = null
    await refresh()
  }
}

/* Auf- und Zuklappen: Bereiche und Rollen getrennt, Standard zu */
const openAreas = ref(new Set<number>())
const openRoles = ref(new Set<number>())
function flip(set: Set<number>, id: number) {
  if (set.has(id)) set.delete(id)
  else set.add(id)
}
const allOpen = computed(() => props.areas.length > 0 && props.areas.every(a => openAreas.value.has(a.id)))
function toggleAll() {
  openAreas.value = allOpen.value ? new Set() : new Set(props.areas.map(a => a.id))
}

const roleName = (id: number) => props.roles.find(r => r.id === id)?.name ?? 'Unbekannte Rolle'
const rankName = (id: number) => props.ranks.find(r => r.id === id)?.name ?? 'Unbekannter Rang'
const areaName = (id: number) => props.areas.find(a => a.id === id)?.name ?? 'Unbekannter Bereich'
const milestoneName = (id: number) => data.value?.milestones.find(m => m.id === id)?.name ?? 'Unbekannter Meilenstein'
const labels = { role: roleName, rank: rankName, area: areaName, milestone: milestoneName }

/* ---------- Regel-Entwurf (alle Regeln, wie im Reiter „Bedingte Freigaben“) ---------- */
const draft = ref<Rule[]>([])
const base = ref('')
function load() {
  draft.value = structuredClone(toRaw(props.rules)).map(r => ({ ...r, conditions: [...(r.conditions ?? [])] }))
  base.value = JSON.stringify(draft.value)
}
watch(() => props.rules, load, { immediate: true })
const dirty = computed(() => JSON.stringify(draft.value) !== base.value)
const isTraining = (r: Rule) => r.conditions.length > 0 || (r.ifRoleId === null && !r.rankIds.length)
const LEVELS: { code: UnlockCode, label: string }[] = [
  { code: 'X', label: 'Freigeschaltet' },
  { code: '1', label: 'Fest ab 1st UP' },
  { code: '2', label: 'Fest ab 2nd UP' },
]
const KINDS = [
  { key: 'roleHours', label: 'Spielzeit in Rolle' },
  { key: 'operation', label: 'Einsatzzeit im Bereich' },
  { key: 'training', label: 'Ausbildungszeit im Bereich' },
  { key: 'milestone', label: 'Meilenstein' },
] as const
type KindKey = (typeof KINDS)[number]['key']
const kindOf = (c: RuleCondition): KindKey => c.kind === 'areaHours' ? c.type : c.kind
const activeRoles = computed(() => props.roles.filter(r => !r.disabled))
const rolesByArea = computed(() => props.areas.map(a => ({ ...a, items: activeRoles.value.filter(r => r.areaId === a.id).sort((x, y) => x.name.localeCompare(y.name, 'de')) })).filter(a => a.items.length))
const milestonesByArea = computed(() => props.areas.map(a => ({ ...a, items: (data.value?.milestones ?? []).filter(m => m.areaId === a.id) })).filter(a => a.items.length))

/** Neue Bedingung bzw. Art wechseln: sinnvolle Vorbelegung aus dem Bereich der Zielrolle */
function defaultCondition(kind: KindKey, targetRoleId: number): RuleCondition | null {
  const areaId = props.roles.find(r => r.id === targetRoleId)?.areaId ?? props.areas[0]?.id
  if (kind === 'roleHours') {
    const same = activeRoles.value.filter(r => r.areaId === areaId && r.id !== targetRoleId)
    const roleId = (same[0] ?? activeRoles.value.find(r => r.id !== targetRoleId))?.id
    return roleId ? { kind: 'roleHours', roleId, hours: 10 } : null
  }
  if (kind === 'milestone') {
    const list = data.value?.milestones ?? []
    const m = list.find(x => x.areaId === areaId) ?? list[0]
    if (!m) {
      toast.add({ title: 'Erst einen Meilenstein anlegen (oben im Bereich).', color: 'warning' })
      return null
    }
    return { kind: 'milestone', milestoneId: m.id }
  }
  return areaId ? { kind: 'areaHours', areaId, type: kind, hours: 10 } : null
}
function setKind(r: Rule, i: number, kind: KindKey, targetRoleId: number) {
  const c = defaultCondition(kind, targetRoleId)
  // Verknüpfung (UND/ODER) zur vorigen Bedingung bleibt
  if (c) r.conditions.splice(i, 1, r.conditions[i]?.or ? { ...c, or: true } : c)
}
function addCondition(r: Rule, targetRoleId: number) {
  const c = defaultCondition('operation', targetRoleId)
  if (c) r.conditions.push(c)
}
function setHours(c: RuleCondition, e: Event) {
  if (c.kind === 'milestone') return
  const v = Number((e.target as HTMLInputElement).value.replace(',', '.'))
  c.hours = Number.isFinite(v) && v > 0 ? Math.round(v * 100) / 100 : c.hours
}
function addRule(roleId: number) {
  const c = defaultCondition('operation', roleId)
  draft.value.push({ ifRoleId: null, ifLevels: [], rankIds: [], rankMode: 'and', thenRoleIds: [roleId], thenLevel: 'X', conditions: c ? [c] : [] })
  openRoles.value.add(roleId)
}
function removeRule(r: Rule) {
  draft.value = draft.value.filter(x => x !== r)
}
const saving = ref(false)
async function saveRules() {
  const empty = draft.value.find(r => r.ifRoleId === null && !r.rankIds.length && !r.conditions.length)
  if (empty) {
    toast.add({ title: `Die Regel für ${empty.thenRoleIds.map(roleName).join(', ')} hat keine Bedingung.`, color: 'error' })
    return
  }
  saving.value = true
  try {
    const res = await $fetch<{ granted?: number }>('/api/admin/roles', { method: 'POST', body: { op: 'rules', rules: draft.value.map(({ id: _id, ...r }) => r), version: props.version } })
    toast.add({ title: `Ausbildungscenter gespeichert.${res.granted ? ` ${res.granted} Freigabe(n) vergeben.` : ''}`, color: 'success' })
    emit('saved')
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    saving.value = false
  }
}

type Milestone = NonNullable<typeof data.value>['milestones'][number]
const areas = computed(() => props.areas)
const groups = computed(() => props.areas.map((a) => {
  const roles = props.roles
    .filter(r => r.areaId === a.id && !r.disabled)
    .sort((x, y) => x.name.localeCompare(y.name, 'de'))
    .map(r => ({
      ...r,
      training: draft.value.filter(x => x.thenRoleIds.includes(r.id) && isTraining(x)),
      live: draft.value.filter(x => x.thenRoleIds.includes(r.id) && !isTraining(x)),
    }))
  const milestones: Milestone[] = (data.value?.milestones ?? []).filter(m => m.areaId === a.id)
  return { ...a, roles, milestones }
}))

/* Meilensteine */
const newName = ref<Record<number, string>>({})
async function add(areaId: number) {
  const name = (newName.value[areaId] ?? '').trim()
  if (!name) return
  if (await send({ op: 'add', areaId, name }, `Meilenstein „${name}“ angelegt.`, `add-${areaId}`)) newName.value[areaId] = ''
}
function rename(m: Milestone, e: Event) {
  const el = e.target as HTMLInputElement
  const v = el.value.trim().replace(/\s+/g, ' ')
  if (!v) {
    el.value = m.name
    return
  }
  if (v !== m.name) send({ op: 'update', id: m.id, name: v }, null, m.id)
}
function describe(m: Milestone, e: Event) {
  const v = (e.target as HTMLInputElement).value
  if (v.trim() !== m.description) send({ op: 'update', id: m.id, description: v }, null, m.id)
}
const move = (m: Milestone, dir: -1 | 1) => send({ op: 'move', id: m.id, dir }, null, m.id)
function deleteQuestion(m: Milestone) {
  const parts = []
  if (m.achieved) parts.push(`aus ${m.achieved} Profil(en)`)
  if (m.rules) parts.push(`mit ${m.rules} Regel(n)`)
  return `Wirklich löschen (${parts.join(', ')})?`
}
/** Löschen in zwei Schritten, wenn Mitglieder den Meilenstein schon haben oder Regeln ihn nutzen */
const confirmDelete = ref<number | null>(null)
async function remove(m: Milestone) {
  if ((m.achieved || m.rules) && confirmDelete.value !== m.id) {
    confirmDelete.value = m.id
    return
  }
  confirmDelete.value = null
  // Regeln mit diesem Meilenstein löscht der Server mit → Regelliste neu laden
  if (await send({ op: 'delete', id: m.id, confirm: true }, `„${m.name}“ gelöscht.`, m.id) && m.rules) emit('saved')
}
</script>

<template>
  <EuCard>
    <div class="flex flex-wrap items-start gap-3 border-b border-line px-5 py-4">
      <div class="min-w-0 flex-1">
        <EuLabel
          as="p"
          class="m-0 mb-1.5"
        >
          AUSBILDUNGSCENTER
        </EuLabel>
        <p class="m-0 text-[14px] text-ink">
          Je Bereich die Meilensteine der Ausbildung und je Rolle die Bedingungen, unter denen sie freigeschaltet wird.
        </p>
        <p class="mt-1.5 mb-0 text-[12px] leading-normal text-ink-muted">
          Meilensteine (z. B. „Abschluss Stufe II“) legt man hier je Bereich an. Abgehakt werden sie im Profil im Reiter
          „Ausbildungen“ von allen mit der Funktion „Meilensteine vergeben“.
        </p>
      </div>
      <EuButton
        size="s"
        data-testid="tc-toggle-all"
        @click="toggleAll"
      >
        {{ allOpen ? 'Alle einklappen' : 'Alle ausklappen' }}
      </EuButton>
    </div>

    <div class="flex flex-col gap-4 px-5 py-4">
      <section
        v-for="g in groups"
        :key="g.id"
        :aria-label="`Bereich ${g.name}`"
        class="overflow-hidden rounded-md border border-l-4"
        :style="{ borderColor: g.color }"
        data-testid="tc-area"
      >
        <button
          type="button"
          class="flex w-full cursor-pointer items-center gap-2 border-0 px-4 py-2.5 text-left font-sans text-ink"
          :class="openAreas.has(g.id) ? 'border-b' : ''"
          :style="{ borderColor: g.color, background: `color-mix(in srgb, ${g.color} 18%, transparent)` }"
          :aria-expanded="openAreas.has(g.id)"
          data-testid="tc-area-toggle"
          @click="flip(openAreas, g.id)"
        >
          <span
            class="w-3 font-mono text-[11px] text-ink-muted"
            aria-hidden="true"
          >{{ openAreas.has(g.id) ? '▾' : '▸' }}</span>
          <span
            class="size-2.5 rounded-full"
            :style="{ background: g.color }"
          />
          <EuLabel
            as="h3"
            class="m-0"
          >
            {{ g.name }}
          </EuLabel>
          <span class="font-mono text-[10px] text-ink-dim">
            {{ g.milestones.length }} {{ g.milestones.length === 1 ? 'Meilenstein' : 'Meilensteine' }} ·
            {{ g.roles.length }} {{ g.roles.length === 1 ? 'Rolle' : 'Rollen' }}
          </span>
        </button>

        <div
          v-if="openAreas.has(g.id)"
          class="flex flex-col"
        >
          <!-- Meilensteine -->
          <div
            class="flex flex-col gap-2 border-b border-line px-4 py-3.5"
            data-testid="tc-milestones"
          >
            <EuLabel
              as="h4"
              class="m-0"
            >
              MEILENSTEINE
            </EuLabel>
            <p
              v-if="!g.milestones.length"
              class="m-0 text-[13px] text-ink-muted"
            >
              Noch keine Meilensteine in diesem Bereich.
            </p>
            <div
              v-for="(m, idx) in g.milestones"
              :key="m.id"
              class="flex flex-wrap items-center gap-2"
              data-testid="tc-milestone"
            >
              <span class="w-6 font-mono text-[11px] text-ink-dim">{{ idx + 1 }}.</span>
              <EuInput
                size="s"
                class="w-64 max-w-full"
                :value="m.name"
                :aria-label="`Name von ${m.name}`"
                maxlength="128"
                @change="rename(m, $event)"
              />
              <EuInput
                size="s"
                class="min-w-40 flex-1"
                :value="m.description"
                placeholder="Beschreibung (optional)"
                :aria-label="`Beschreibung von ${m.name}`"
                maxlength="2000"
                @change="describe(m, $event)"
              />
              <span
                class="font-mono text-[11px] text-ink-muted"
                :title="`${m.achieved} Mitglied(er) haben diesen Meilenstein erreicht`"
              >{{ m.achieved }} erreicht</span>
              <span class="flex gap-1">
                <EuButton
                  size="s"
                  :disabled="idx === 0 || busy !== null"
                  :aria-label="`${m.name} nach oben`"
                  @click="move(m, -1)"
                >↑</EuButton>
                <EuButton
                  size="s"
                  :disabled="idx === g.milestones.length - 1 || busy !== null"
                  :aria-label="`${m.name} nach unten`"
                  @click="move(m, 1)"
                >↓</EuButton>
                <EuButton
                  size="s"
                  variant="danger"
                  :disabled="busy !== null"
                  data-testid="tc-milestone-delete"
                  @click="remove(m)"
                >{{ confirmDelete === m.id ? deleteQuestion(m) : 'Löschen' }}</EuButton>
              </span>
            </div>
            <form
              class="flex flex-wrap items-center gap-2"
              @submit.prevent="add(g.id)"
            >
              <span class="w-6 font-mono text-[11px] text-ink-dim">+</span>
              <EuInput
                v-model="newName[g.id]"
                size="s"
                class="w-64 max-w-full"
                placeholder="Neuer Meilenstein, z. B. Abschluss Stufe I"
                :aria-label="`Neuer Meilenstein in ${g.name}`"
                maxlength="128"
                data-testid="tc-milestone-new"
              />
              <EuButton
                type="submit"
                size="s"
                variant="accent"
                :disabled="!newName[g.id]?.trim() || busy !== null"
                data-testid="tc-milestone-add"
              >
                + Meilenstein
              </EuButton>
            </form>
          </div>

          <!-- Rollen -->
          <p
            v-if="!g.roles.length"
            class="m-0 px-4 py-3.5 text-[13px] text-ink-muted"
          >
            Keine aktiven Rollen in diesem Bereich.
          </p>
          <div
            v-for="r in g.roles"
            :key="r.id"
            class="border-b border-line last:border-b-0"
            data-testid="tc-role"
          >
            <button
              type="button"
              class="flex w-full cursor-pointer items-center gap-2 border-0 bg-transparent px-4 py-2.5 text-left font-sans text-[14px] text-ink hover:bg-surface-200"
              :aria-expanded="openRoles.has(r.id)"
              @click="flip(openRoles, r.id)"
            >
              <span
                class="w-3 font-mono text-[11px] text-ink-muted"
                aria-hidden="true"
              >{{ openRoles.has(r.id) ? '▾' : '▸' }}</span>
              <span class="font-semibold">{{ r.name }}</span>
              <EuChip
                v-if="r.baseUnlock"
                variant="ok"
              >
                GRUNDFREIGABE
              </EuChip>
              <EuChip
                v-if="r.lockedAll"
                variant="danger"
              >
                FÜR ALLE GESPERRT
              </EuChip>
              <span class="ml-auto font-mono text-[10px] text-ink-dim">
                {{ r.training.length + r.live.length }} {{ r.training.length + r.live.length === 1 ? 'Regel' : 'Regeln' }}
              </span>
            </button>
            <div
              v-if="openRoles.has(r.id)"
              class="flex flex-col gap-3 px-4 pb-3.5 pl-9"
              data-testid="tc-role-body"
            >
              <p
                v-if="!r.training.length && !r.live.length"
                class="m-0 text-[13px] text-ink-muted"
              >
                Noch keine Bedingung für diese Rolle.
              </p>
              <div
                v-for="(x, xi) in r.training"
                :key="xi"
                class="flex flex-col gap-2 rounded-md border border-line bg-surface-200 px-3.5 py-3"
                data-testid="tc-rule"
              >
                <div class="flex flex-wrap items-center gap-2 text-[13px] text-ink-soft">
                  <span>Freigabe</span>
                  <EuInput
                    v-model="x.thenLevel"
                    as="select"
                    size="s"
                    class="w-40"
                    :aria-label="`Stufe für ${r.name}`"
                  >
                    <option
                      v-for="l in LEVELS"
                      :key="l.code"
                      :value="l.code"
                    >
                      {{ l.label }}
                    </option>
                  </EuInput>
                  <span>, wenn die Bedingungen erfüllt sind:</span>
                  <EuButton
                    size="s"
                    variant="danger"
                    class="ml-auto"
                    @click="removeRule(x)"
                  >
                    Regel löschen
                  </EuButton>
                </div>
                <p
                  v-if="x.ifRoleId !== null || x.rankIds.length"
                  class="m-0 text-[12px] text-ink-muted"
                >
                  Dazu: {{ unlockRuleText({ ...x, id: 0, conditions: [] }, labels).replace(/^Wenn /, '').replace(/, dann .*$/, '') }}
                  (änderbar unter „Bedingte Freigaben“)
                </p>
                <p
                  v-if="x.thenRoleIds.length > 1"
                  class="m-0 text-[12px] text-ink-muted"
                >
                  Gilt auch für: {{ x.thenRoleIds.filter(id => id !== r.id).map(roleName).join(', ') }}
                </p>
                <div
                  v-for="(c, ci) in x.conditions"
                  :key="ci"
                  class="flex flex-wrap items-center gap-2"
                  data-testid="tc-condition"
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
                    data-testid="tc-condition-join"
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
                    @change="setKind(x, ci, ($event.target as HTMLSelectElement).value as KindKey, r.id)"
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
                      :value="String(c.hours).replace('.', ',')"
                      aria-label="Stunden"
                      @change="setHours(c, $event)"
                    />
                    <span class="text-[13px] text-ink-soft">h {{ c.kind === 'roleHours' ? 'als' : 'in' }}</span>
                  </template>
                  <EuInput
                    v-if="c.kind === 'roleHours'"
                    v-model="c.roleId"
                    as="select"
                    size="s"
                    class="w-56 max-w-full"
                    aria-label="Rolle"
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
                    v-else-if="c.kind === 'areaHours'"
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
                    @click="x.conditions.splice(ci, 1)"
                  >
                    ✕
                  </EuButton>
                </div>
                <div class="flex flex-wrap items-center gap-2">
                  <EuButton
                    size="s"
                    variant="accent"
                    data-testid="tc-condition-add"
                    @click="addCondition(x, r.id)"
                  >
                    + Bedingung
                  </EuButton>
                  <span class="text-[12px] text-ink-muted">
                    {{ x.conditions.length ? `Wenn ${ruleConditionsText(x.conditions, labels)}` : 'Noch keine Bedingung.' }}
                  </span>
                </div>
              </div>
              <div
                v-if="r.live.length"
                class="flex flex-col gap-1"
              >
                <EuLabel
                  as="p"
                  class="m-0"
                >
                  LIVE BERECHNET (ROLLE/RANG)
                </EuLabel>
                <p
                  v-for="(x, xi) in r.live"
                  :key="xi"
                  class="m-0 text-[13px] text-ink-soft"
                >
                  {{ unlockRuleText({ ...x, id: 0 }, labels) }}
                </p>
              </div>
              <div class="flex flex-wrap gap-2">
                <EuButton
                  size="s"
                  variant="accent"
                  data-testid="tc-rule-add"
                  @click="addRule(r.id)"
                >
                  + Ausbildungsregel
                </EuButton>
                <EuButton
                  size="s"
                  variant="ghost"
                  @click="emit('editRules')"
                >
                  Rolle/Rang-Regeln bearbeiten →
                </EuButton>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
    <div
      class="sticky bottom-0 flex flex-wrap items-center gap-3 border-t border-line bg-surface-100 px-5 py-4"
    >
      <span class="min-w-60 flex-1 text-[12px] text-ink-muted">
        Regeln mit Bedingungen werden einmalig vergeben: Sind sie erfüllt, trägt das Portal die Freigabe als eigene
        Freigabe ein, und sie bleibt. UND bindet stärker als ODER: „A und B oder C“ heißt „(A und B) oder C“.
      </span>
      <template v-if="dirty">
        <EuButton @click="load">
          Verwerfen
        </EuButton>
        <EuButton
          variant="primary"
          :disabled="saving"
          data-testid="tc-save"
          @click="saveRules"
        >
          Speichern
        </EuButton>
      </template>
    </div>
  </EuCard>
</template>
