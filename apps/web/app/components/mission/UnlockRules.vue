<script setup lang="ts">
/**
 * 06.2 Reiter „Bedingte Freigaben“ (AD-10) wie in der Demo: „#n Wenn [Rolle] [Stufen] → dann [Rollen] mindestens [Stufe]“.
 * Die Bedingung ist eine Stufenliste (z. B. nur 2nd UP oder freigeschaltet); „mindestens“ ist eine Vorbelegung.
 * Änderungen werden gesammelt und mit „Regeln speichern“ übernommen. Die Regeln stehen nach dem Bereich ihrer
 * Bedingungsrolle gruppiert, wie sie geladen wurden – damit eine Regel beim Bearbeiten nicht wegspringt. Neue Regeln
 * stehen bis zum Speichern unten. Innerhalb eines Bereichs lassen sich Regeln mit ↑/↓ umsortieren. Gespeichert wird in der angezeigten Reihenfolge, damit „Regel #n“ in Meldungen passt.
 * Zusätzlich kann eine Regel Ränge verlangen (einer davon genügt), verknüpft mit der Rolle per UND/ODER – oder nur den
 * Rang („keine Rolle“). Solche Regeln stehen in der Gruppe „Nur Rang“.
 * Stunden- und Meilenstein-Bedingungen bearbeitet man im Reiter „Ausbildungscenter“; hier stehen sie nur als Text und
 * bleiben beim Speichern erhalten. Regeln ganz ohne Rolle und Rang stehen in der Gruppe „Nur Ausbildung“.
 */
import { conditionGroups, formatLevels, levelsAtLeast, type RankMode, type RuleCondition, ruleConditionsText, type UnlockCode } from '@eudef/domain'
import { apiError } from '~/utils/format'

interface Rule { ifRoleId: number | null, ifLevels: UnlockCode[], rankIds: number[], rankMode: RankMode, thenRoleIds: number[], thenLevel: UnlockCode, conditions?: RuleCondition[] }
const props = defineProps<{
  /** Meilensteine für die Bedingungstexte */
  milestones?: { id: number, name: string }[]
  roles: { id: number, name: string, disabled: boolean, areaId: number }[]
  areas: { id: number, name: string, color: string }[]
  /** Ränge nach Rangtabelle; `key` = Rangfolge über alle Laufbahnen (höher = höherer Rang) */
  ranks: { id: number, name: string, key: number, trackId: number, track: string }[]
  rules: Rule[]
  version: string
}>()
const emit = defineEmits<{ saved: [], training: [] }>()
const toast = useToast()

const draft = ref<Rule[]>([])
/** Gruppe je Entwurfsregel (Bereich der Bedingungsrolle beim Laden, 'rank' ohne Rolle, 'new' für neue), parallel zu `draft` */
type GroupKey = number | 'rank' | 'training' | 'new'
const groupKeys = ref<GroupKey[]>([])
const base = ref('')
function load() {
  draft.value = structuredClone(toRaw(props.rules)).map(r => ({ ...r, ifLevels: [...r.ifLevels], rankIds: [...r.rankIds], thenRoleIds: [...r.thenRoleIds] }))
  groupKeys.value = draft.value.map(r => r.ifRoleId === null
    ? (r.rankIds.length ? 'rank' : 'training')
    : props.roles.find(x => x.id === r.ifRoleId)?.areaId ?? 0)
  base.value = JSON.stringify(draft.value)
}
watch(() => props.rules, load, { immediate: true })
const dirty = computed(() => JSON.stringify(draft.value) !== base.value)

const active = computed(() => props.roles.filter(r => !r.disabled))
const roleName = (id: number) => props.roles.find(r => r.id === id)?.name ?? 'Unbekannte Rolle'

/** Rangname, bei gleichnamigen Rängen mehrerer Rangtabellen mit Tabelle in Klammern (wie im Profil) */
const rankLabels = computed(() => {
  const count = new Map<string, number>()
  for (const r of props.ranks) count.set(r.name, (count.get(r.name) ?? 0) + 1)
  return new Map(props.ranks.map(r => [r.id, (count.get(r.name) ?? 0) > 1 ? `${r.name} (${r.track})` : r.name]))
})
const rankName = (id: number) => rankLabels.value.get(id) ?? 'Unbekannter Rang'
/** Ränge je Rangtabelle für die Auswahllisten */
const rankTracks = computed(() => {
  const out: { id: number, name: string, items: typeof props.ranks }[] = []
  for (const r of props.ranks) {
    let t = out.find(x => x.id === r.trackId)
    if (!t) out.push(t = { id: r.trackId, name: r.track, items: [] })
    t.items.push(r)
  }
  return out
})
const rankGroups = (r: Rule) => rankTracks.value.map(t => ({ ...t, items: t.items.filter(x => !r.rankIds.includes(x.id)) })).filter(t => t.items.length)
/** Ränge in Rangfolge über alle Laufbahnen, damit die Chips nicht in Klickreihenfolge stehen */
function sortRanks(ids: number[]) {
  const key = new Map(props.ranks.map(r => [r.id, r.key]))
  return [...new Set(ids)].sort((a, b) => (key.get(a) ?? 1e9) - (key.get(b) ?? 1e9))
}
function addRank(r: Rule, e: Event) {
  const el = e.target as HTMLSelectElement
  const id = Number(el.value)
  el.value = ''
  if (id) r.rankIds = sortRanks([...r.rankIds, id])
}
/** „ab Rang …“: diesen und alle höheren Ränge, auch aus höheren Laufbahnen (Rangfolge wie beim Mindestrang) */
function addRanksFrom(r: Rule, e: Event) {
  const el = e.target as HTMLSelectElement
  const id = Number(el.value)
  el.value = ''
  const from = props.ranks.find(x => x.id === id)
  if (!from) return
  r.rankIds = sortRanks([...r.rankIds, ...props.ranks.filter(x => x.key >= from.key).map(x => x.id)])
}
/** Bedingungsrolle wählen; leer = nur Rang. Rolle wieder gewählt ohne Stufen → „mindestens 1st UP“ vorbelegen */
function setRole(r: Rule, e: Event) {
  const v = Number((e.target as HTMLSelectElement).value)
  r.ifRoleId = v || null
  if (r.ifRoleId !== null && !r.ifLevels.length) r.ifLevels = levelsAtLeast('1')
}

/** Rollen je Bereich für die Auswahllisten (Bereiche in ihrer Reihenfolge, Rollen ohne Bereich zuletzt) */
function byArea<T extends { areaId: number }>(list: T[]) {
  const out = props.areas.map(a => ({ key: a.id, name: a.name, items: list.filter(r => r.areaId === a.id) }))
  const rest = list.filter(r => !props.areas.some(a => a.id === r.areaId))
  if (rest.length) out.push({ key: 0, name: 'Ohne Bereich', items: rest })
  return out.filter(g => g.items.length)
}
const roleGroups = computed(() => byArea(props.roles))
const targetGroups = (r: Rule) => byArea(active.value.filter(x => x.id !== r.ifRoleId && !r.thenRoleIds.includes(x.id)))

/** Regeln nach Bereich; `i` = Index im Entwurf, `n` = angezeigte Nummer */
const ruleGroups = computed(() => {
  const withArea = draft.value.map((r, i) => ({ r, i, key: groupKeys.value[i] ?? 'new' as GroupKey }))
  const groups: { key: GroupKey, name: string, color: string | null, items: typeof withArea }[] = props.areas
    .map(a => ({ key: a.id, name: a.name, color: a.color, items: withArea.filter(x => x.key === a.id) }))
  const rest = withArea.filter(x => typeof x.key === 'number' && !props.areas.some(a => a.id === x.key))
  if (rest.length) groups.push({ key: 0, name: 'Ohne Bereich', color: null, items: rest })
  groups.push({ key: 'rank', name: 'Nur Rang', color: null, items: withArea.filter(x => x.key === 'rank') })
  groups.push({ key: 'training', name: 'Nur Ausbildung (Stunden, Meilensteine)', color: null, items: withArea.filter(x => x.key === 'training') })
  groups.push({ key: 'new', name: 'Neu – noch nicht gespeichert', color: null, items: withArea.filter(x => x.key === 'new') })
  let n = 0
  return groups.filter(g => g.items.length).map(g => ({ ...g, items: g.items.map(x => ({ ...x, n: ++n })) }))
})
const LEVELS: { code: UnlockCode, label: string }[] = [
  { code: 'X', label: 'Freigeschaltet' },
  { code: '1', label: 'Fest ab 1st UP' },
  { code: '2', label: 'Fest ab 2nd UP' },
]
/** „mindestens …“, wenn die Stufen genau einer Mindeststufe entsprechen, sonst die Aufzählung */
function condText(levels: UnlockCode[]) {
  const f = formatLevels(levels)
  const min = LEVELS.find(l => formatLevels(levelsAtLeast(l.code)) === f)
  if (min) return `mindestens ${min.label}`
  return levels.length ? `genau ${LEVELS.filter(l => levels.includes(l.code)).map(l => l.label).join(' oder ')}` : 'keine Stufe gewählt'
}
/** Bedingung als Satzteil: Rolle, Rang oder beides mit und/oder */
function ruleCondText(r: Rule) {
  const role = r.ifRoleId === null ? '' : `${roleName(r.ifRoleId)} ${condText(r.ifLevels)}`
  const rank = r.rankIds.length ? `Rang ${r.rankIds.map(rankName).join(' oder ')}` : ''
  const head = role && rank ? `${role} ${r.rankMode === 'or' ? 'oder' : 'und'} ${rank}` : role || rank
  const extra = trainingText(r)
  if (!extra) return head || 'keine Bedingung gewählt'
  return head ? `${role && rank && r.rankMode === 'or' ? `(${head})` : head} und ${extra}` : extra
}
const areaName = (id: number) => props.areas.find(a => a.id === id)?.name ?? 'Unbekannter Bereich'
const milestoneName = (id: number) => props.milestones?.find(m => m.id === id)?.name ?? 'Unbekannter Meilenstein'
/** Ausbildungscenter-Bedingungen als Text („mind. 20 h als …“ und …) */
function trainingText(r: Rule) {
  const text = ruleConditionsText(r.conditions ?? [], { role: roleName, area: areaName, milestone: milestoneName })
  return conditionGroups(r.conditions ?? []).length > 1 ? `(${text})` : text
}
function toggleLevel(r: Rule, c: UnlockCode) {
  r.ifLevels = r.ifLevels.includes(c) ? r.ifLevels.filter(x => x !== c) : [...r.ifLevels, c]
}
function setMin(r: Rule, e: Event) {
  const v = (e.target as HTMLSelectElement).value as UnlockCode | ''
  ;(e.target as HTMLSelectElement).value = ''
  if (v) r.ifLevels = levelsAtLeast(v)
}
function addTarget(r: Rule, e: Event) {
  const el = e.target as HTMLSelectElement
  const id = Number(el.value)
  el.value = ''
  if (id && !r.thenRoleIds.includes(id)) r.thenRoleIds = [...r.thenRoleIds, id]
}
function addRule() {
  const first = active.value[0]
  if (!first) return
  draft.value.push({ ifRoleId: first.id, ifLevels: levelsAtLeast('1'), rankIds: [], rankMode: 'and', thenRoleIds: [], thenLevel: '2' })
  groupKeys.value.push('new')
}
/** Regel innerhalb ihrer Gruppe um eine Stelle verschieben (tauscht mit der Nachbarregel derselben Gruppe) */
function moveRule(i: number, dir: -1 | 1) {
  const g = ruleGroups.value.find(x => x.items.some(y => y.i === i))
  if (!g) return
  const pos = g.items.findIndex(y => y.i === i)
  const other = g.items[pos + dir]
  if (!other) return
  const j = other.i
  const d = draft.value
  ;[d[i], d[j]] = [d[j]!, d[i]!]
  const k = groupKeys.value
  ;[k[i], k[j]] = [k[j]!, k[i]!]
}
function removeRule(i: number) {
  draft.value.splice(i, 1)
  groupKeys.value.splice(i, 1)
}
/* Bereiche auf- und zuklappen (wie im Ausbildungscenter), Standard zu; neue Regeln immer offen */
const openGroups = ref(new Set<GroupKey>())
const isOpen = (k: GroupKey) => k === 'new' || openGroups.value.has(k)
function flip(k: GroupKey) {
  if (openGroups.value.has(k)) openGroups.value.delete(k)
  else openGroups.value.add(k)
}
const allOpen = computed(() => ruleGroups.value.every(g => isOpen(g.key)))
function toggleAll() {
  openGroups.value = allOpen.value ? new Set() : new Set(ruleGroups.value.map(g => g.key))
}

const busy = ref(false)
async function save() {
  busy.value = true
  try {
    await $fetch('/api/admin/roles', { method: 'POST', body: { op: 'rules', rules: ruleGroups.value.flatMap(g => g.items.map(x => x.r)), version: props.version } })
    toast.add({ title: 'Bedingte Freigaben gespeichert.', color: 'success' })
    emit('saved')
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = false
  }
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
          BEDINGTE FREIGABEN
        </EuLabel>
        <p class="m-0 text-[14px] text-ink">
          Hat ein Mitglied die Bedingungsrolle in einer der gewählten Stufen, bekommt es die Folge-Rollen automatisch
          mindestens in der Zielstufe. Optional zählt auch der Rang: einer der gewählten Ränge muss passen – zusätzlich
          zur Rolle (UND), statt der Rolle (ODER) oder ganz ohne Rolle.
        </p>
        <p class="mt-1.5 mb-0 text-[12px] leading-normal text-ink-muted">
          Regeln heben nur an – eine höhere eigene Freigabe bleibt, „Verboten“ gewinnt immer. Sie werden live berechnet:
          Fällt die Bedingung weg (Änderung, Herabstufung, Degradierung oder Rollensperre per Sanktion), fallen auch die abgeleiteten
          Freigaben weg. Regeln können aufeinander aufbauen. Nach einer Änderung hier überschreibt der Import der
          Mitgliederliste die Regeln nur noch mit <code class="font-mono">--force-rules</code>.
          Regeln mit Stunden oder Meilensteinen (Ausbildungscenter) werden dagegen einmalig vergeben: Ist die Bedingung
          erfüllt, trägt das Portal die Freigabe als eigene Freigabe ein, und sie bleibt.
        </p>
      </div>
      <EuButton
        v-if="ruleGroups.length"
        size="s"
        data-testid="unlock-rules-toggle-all"
        @click="toggleAll"
      >
        {{ allOpen ? 'Alle einklappen' : 'Alle ausklappen' }}
      </EuButton>
    </div>
    <p
      v-if="!draft.length"
      class="m-0 border-b border-line px-5 py-4 text-[13px] text-ink-muted"
    >
      Noch keine Regeln.
    </p>
    <div
      v-if="ruleGroups.length"
      class="flex flex-col gap-4 border-b border-line px-5 py-4"
    >
      <section
        v-for="g in ruleGroups"
        :key="g.key"
        :aria-label="`Regeln für Bereich ${g.name}`"
        class="overflow-hidden rounded-md border border-l-4"
        :class="g.color ? '' : 'border-dashed border-line'"
        :style="g.color ? { borderColor: g.color } : undefined"
        data-testid="unlock-rule-group"
      >
        <button
          type="button"
          class="flex w-full cursor-pointer items-center gap-2 border-0 px-4 py-2 text-left font-sans text-ink"
          :class="[isOpen(g.key) ? 'border-b' : '', g.color ? '' : 'border-line bg-surface-200']"
          :style="g.color ? { borderColor: g.color, background: `color-mix(in srgb, ${g.color} 18%, transparent)` } : undefined"
          :aria-expanded="isOpen(g.key)"
          data-testid="unlock-rule-group-toggle"
          @click="flip(g.key)"
        >
          <span
            class="w-3 font-mono text-[11px] text-ink-muted"
            aria-hidden="true"
          ><EuGlyph :name="isOpen(g.key) ? 'chevron-down' : 'chevron-right'" /></span>
          <span
            v-if="g.color"
            class="size-2.5 rounded-full"
            :style="{ background: g.color }"
          />
          <EuLabel
            as="h3"
            class="m-0"
          >
            {{ g.name }}
          </EuLabel>
          <span class="font-mono text-[10px] text-ink-dim">{{ g.items.length }} {{ g.items.length === 1 ? 'Regel' : 'Regeln' }}</span>
        </button>
        <template v-if="isOpen(g.key)">
          <div
            v-for="({ r, i, n }, idx) in g.items"
            :key="i"
            class="flex flex-col gap-2 border-b border-line px-4 py-3.5 last:border-b-0"
            data-testid="unlock-rule"
          >
            <div class="flex flex-wrap items-center gap-2.5 text-[14px] text-ink-soft">
              <span class="font-mono text-[11px] text-ink-dim">#{{ n }}</span>
              Wenn
              <EuInput
                as="select"
                class="w-50 max-w-full"
                :value="r.ifRoleId ?? ''"
                :aria-label="`Regel ${n}: Bedingungsrolle`"
                @change="setRole(r, $event)"
              >
                <option value="">
                  {{ r.conditions?.length ? '– keine Rolle –' : '– keine Rolle (nur Rang) –' }}
                </option>
                <optgroup
                  v-for="rg in roleGroups"
                  :key="rg.key"
                  :label="rg.name"
                >
                  <option
                    v-for="ro in rg.items"
                    :key="ro.id"
                    :value="ro.id"
                  >
                    {{ ro.name }}{{ ro.disabled ? ' (deaktiviert)' : '' }}
                  </option>
                </optgroup>
              </EuInput>
              <span
                v-if="r.ifRoleId !== null"
                role="group"
                :aria-label="`Regel ${n}: Stufen der Bedingung`"
                class="flex gap-1"
              >
                <EuButton
                  v-for="l in LEVELS"
                  :key="l.code"
                  size="s"
                  :aria-pressed="r.ifLevels.includes(l.code)"
                  @click="toggleLevel(r, l.code)"
                >{{ l.label }}</EuButton>
              </span>
              <EuInput
                v-if="r.ifRoleId !== null"
                as="select"
                size="s"
                class="w-36 max-w-full"
                value=""
                :aria-label="`Regel ${n}: mindestens …`"
                @change="setMin(r, $event)"
              >
                <option value="">
                  mindestens …
                </option>
                <option
                  v-for="l in LEVELS"
                  :key="l.code"
                  :value="l.code"
                >
                  {{ l.label }}
                </option>
              </EuInput>
            </div>
            <div
              class="flex flex-wrap items-center gap-2.5 text-[14px] text-ink-soft"
              data-testid="unlock-rule-ranks"
            >
              <span class="font-mono text-[11px] text-ink-dim">+</span>
              <span
                v-if="r.ifRoleId !== null && r.rankIds.length"
                role="group"
                :aria-label="`Regel ${n}: Rolle und Rang verknüpfen`"
                class="flex gap-1"
              >
                <EuButton
                  size="s"
                  :aria-pressed="r.rankMode === 'and'"
                  title="Rolle und Rang müssen beide passen"
                  @click="r.rankMode = 'and'"
                >UND</EuButton>
                <EuButton
                  size="s"
                  :aria-pressed="r.rankMode === 'or'"
                  title="Rolle oder Rang genügt"
                  @click="r.rankMode = 'or'"
                >ODER</EuButton>
              </span>
              {{ r.rankIds.length ? 'Rang' : r.ifRoleId === null ? 'Rang' : 'Rang (optional)' }}
              <span
                v-for="k in r.rankIds"
                :key="k"
                class="inline-flex items-center gap-1.5 rounded-sm border border-line bg-surface-300 py-1 pr-1 pl-2.5 text-[13px] text-ink"
              >
                {{ rankName(k) }}
                <button
                  type="button"
                  class="cursor-pointer border-0 bg-transparent px-1 text-danger-text"
                  :aria-label="`Rang ${rankName(k)} aus Regel ${n} entfernen`"
                  @click="r.rankIds = r.rankIds.filter(x => x !== k)"
                >×</button>
              </span>
              <span
                v-if="r.rankIds.length > 1"
                class="text-[12px] text-ink-muted"
              >(einer davon genügt)</span>
              <EuInput
                as="select"
                size="s"
                class="w-44 max-w-full"
                value=""
                :aria-label="`Regel ${n}: Rang hinzufügen`"
                @change="addRank(r, $event)"
              >
                <option value="">
                  + Rang …
                </option>
                <optgroup
                  v-for="t in rankGroups(r)"
                  :key="t.id"
                  :label="t.name"
                >
                  <option
                    v-for="k in t.items"
                    :key="k.id"
                    :value="k.id"
                  >
                    {{ k.name }}
                  </option>
                </optgroup>
              </EuInput>
              <EuInput
                as="select"
                size="s"
                class="w-44 max-w-full"
                value=""
                :aria-label="`Regel ${n}: ab Rang …`"
                title="Diesen und alle höheren Ränge hinzufügen, auch aus höheren Laufbahnen"
                @change="addRanksFrom(r, $event)"
              >
                <option value="">
                  ab Rang …
                </option>
                <optgroup
                  v-for="t in rankTracks"
                  :key="t.id"
                  :label="t.name"
                >
                  <option
                    v-for="k in t.items"
                    :key="k.id"
                    :value="k.id"
                  >
                    {{ k.name }}
                  </option>
                </optgroup>
              </EuInput>
            </div>
            <div
              v-if="r.conditions?.length"
              class="flex flex-wrap items-center gap-2.5 text-[14px] text-ink-soft"
              data-testid="unlock-rule-training"
            >
              <span class="font-mono text-[11px] text-ink-dim">+</span>
              <span>und {{ trainingText(r) }}</span>
              <EuChip variant="rule">
                EINMALIG VERGEBEN
              </EuChip>
              <EuButton
                size="s"
                variant="ghost"
                @click="emit('training')"
              >
                Im Ausbildungscenter bearbeiten <EuGlyph name="arrow-right" />
              </EuButton>
            </div>
            <div class="flex flex-wrap items-center gap-2.5 text-[14px] text-ink-soft">
              <span class="font-mono text-[11px] text-ink-dim"><EuGlyph name="arrow-right" /></span>
              dann
              <span
                v-for="t in r.thenRoleIds"
                :key="t"
                class="inline-flex items-center gap-1.5 rounded-sm border border-line bg-surface-300 py-1 pr-1 pl-2.5 text-[13px] text-ink"
              >
                {{ roleName(t) }}
                <button
                  type="button"
                  class="cursor-pointer border-0 bg-transparent px-1 text-danger-text"
                  :aria-label="`${roleName(t)} aus Regel ${n} entfernen`"
                  @click="r.thenRoleIds = r.thenRoleIds.filter(x => x !== t)"
                >×</button>
              </span>
              <EuInput
                as="select"
                class="w-50 max-w-full"
                value=""
                :aria-label="`Regel ${n}: Rolle hinzufügen`"
                @change="addTarget(r, $event)"
              >
                <option value="">
                  + Rolle …
                </option>
                <optgroup
                  v-for="rg in targetGroups(r)"
                  :key="rg.key"
                  :label="rg.name"
                >
                  <option
                    v-for="ro in rg.items"
                    :key="ro.id"
                    :value="ro.id"
                  >
                    {{ ro.name }}
                  </option>
                </optgroup>
              </EuInput>
              mindestens
              <EuInput
                v-model="r.thenLevel"
                as="select"
                class="w-40 max-w-full"
                :aria-label="`Regel ${n}: Zielstufe`"
              >
                <option
                  v-for="l in LEVELS"
                  :key="l.code"
                  :value="l.code"
                >
                  {{ l.label }}
                </option>
              </EuInput>
              <span class="ml-auto flex gap-1">
                <EuButton
                  size="icon"
                  variant="ghost"
                  :disabled="idx === 0"
                  :aria-label="`Regel ${n} nach oben`"
                  title="Nach oben"
                  @click="moveRule(i, -1)"
                >
                  ↑
                </EuButton>
                <EuButton
                  size="icon"
                  variant="ghost"
                  :disabled="idx === g.items.length - 1"
                  :aria-label="`Regel ${n} nach unten`"
                  title="Nach unten"
                  @click="moveRule(i, 1)"
                >
                  ↓
                </EuButton>
              </span>
              <EuButton
                size="icon"
                variant="danger"
                :aria-label="`Regel ${n} entfernen`"
                @click="removeRule(i)"
              >
                ×
              </EuButton>
            </div>
            <p class="m-0 text-[12px] text-ink-muted">
              Wenn {{ ruleCondText(r) }}, dann {{ r.thenRoleIds.map(roleName).join(', ') || '…' }}
              mindestens {{ LEVELS.find(l => l.code === r.thenLevel)?.label }}.
            </p>
          </div>
        </template>
      </section>
    </div>
    <div class="flex flex-wrap items-center gap-3 px-5 py-4">
      <EuButton
        variant="accent"
        @click="addRule"
      >
        + Regel
      </EuButton>
      <template v-if="dirty">
        <EuButton
          class="ml-auto"
          @click="load"
        >
          Verwerfen
        </EuButton>
        <EuButton
          variant="primary"
          :disabled="busy"
          data-testid="rules-save"
          @click="save"
        >
          Regeln speichern
        </EuButton>
      </template>
    </div>
  </EuCard>
</template>
