<script setup lang="ts">
/**
 * Slotlisten-Editor (Zeus-Modus, Assistent, 06.1 Slotvorlagen, 02.1 Meine Vorlagen): Teams mit Name, Art, Seite,
 * Modus und Kommentar; Slots mit Rolle, Bereich, Trupp, Buddyteam, Bedingung, festem Inhaber, Kommentar und DLCs.
 * Höchstgrenzen der Begrenzungen werden beim Hinzufügen angezeigt (ME-11).
 */
import type { StoredGroup } from '@eudef/db'
import { BUDDY_TEAMS, conditionLabel, GROUP_KIND_LABELS, groupCategory, maxBlockedAdd, SIDES, type SlotLimit, slotKey, squadLabel } from '@eudef/domain'
import type { SlotTileData } from '~/components/eu/SlotTile.vue'

export interface EditorLists {
  roles: { id: number, name: string, areaId: number, disabled: boolean }[]
  areas: { id: number, code: string, name: string }[]
  dlcs: { id: number, name: string }[]
  members: { id: number, callsign: string }[]
  limits: SlotLimit[]
}

const groups = defineModel<StoredGroup[]>({ required: true })
const props = defineProps<{
  lists: EditorLists
  limitsOverridden?: boolean
  /** Nur dieses Team zeigen (Assistent) */
  only?: number
  occupied?: (key: string) => boolean
  tileOf?: (g: StoredGroup, i: number) => SlotTileData
}>()
const toast = useToast()

const roles = computed(() => props.lists.roles.filter(r => !r.disabled))
const roleName = (id: number) => props.lists.roles.find(r => r.id === id)?.name ?? '?'
const editing = ref<{ g: number, i: number } | null>(null)
defineExpose({ close: () => (editing.value = null) })

function addSlot(gi: number) {
  const r = roles.value[0]
  if (!r) return
  const g = groups.value[gi]!
  const slot = { roleId: r.id, areaId: r.areaId, condition: null, squadKey: '', fixedMemberId: null, buddyTeam: null, note: '', dlcIds: [] }
  if (!props.limitsOverridden) {
    const v = maxBlockedAdd(groups.value, gi, slot, props.lists.limits, roleName)
    if (v) toast.add({ title: `Hinweis: ${v.text}`, color: 'warning' })
  }
  g.slots.push(slot)
  editing.value = { g: gi, i: g.slots.length - 1 }
}
function removeSlot(gi: number, i: number) {
  groups.value[gi]!.slots.splice(i, 1)
  editing.value = null
}
function moveSlot(gi: number, i: number, d: number) {
  const s = groups.value[gi]!.slots
  const j = i + d
  if (j < 0 || j >= s.length) return
  ;[s[i], s[j]] = [s[j]!, s[i]!]
  editing.value = { g: gi, i: j }
}
function removeGroup(gi: number) {
  groups.value.splice(gi, 1)
  editing.value = null
}

type CondKind = '' | 'wb' | 'E' | 'total' | 'count' | 'full' | 'keep'
function condKind(c: StoredGroup['slots'][number]['condition']): CondKind {
  if (!c) return ''
  return c.k === 'slots' || c.k === 'multi' ? 'keep' : c.k
}
function setCond(s: StoredGroup['slots'][number], k: CondKind, gKey: string) {
  if (k === 'keep') return
  const other = groups.value.find(g => g.key !== gKey)?.key ?? gKey
  s.condition = k === '' ? null : k === 'total' ? { k, n: 14 } : k === 'count' ? { k, group: other, n: 3 } : k === 'full' ? { k, teams: [other] } : { k }
}
function toggleTeam(s: StoredGroup['slots'][number], key: string) {
  if (s.condition?.k !== 'full') return
  const t = s.condition.teams
  s.condition.teams = t.includes(key) ? t.filter(x => x !== key) : [...t, key]
}
function toggleDlc(s: StoredGroup['slots'][number], id: number) {
  s.dlcIds = s.dlcIds.includes(id) ? s.dlcIds.filter(x => x !== id) : [...s.dlcIds, id]
}
function setRole(s: StoredGroup['slots'][number], id: number) {
  s.roleId = id
  s.areaId = props.lists.roles.find(r => r.id === id)?.areaId ?? s.areaId
}
function plainTile(g: StoredGroup, i: number): SlotTileData {
  const s = g.slots[i]!
  return {
    key: slotKey(g.key, i),
    role: roleName(s.roleId),
    note: s.note,
    state: s.condition ? 'lock' : 'free',
    sub: s.condition ? conditionLabel(s.condition, groups.value, roleName) : '',
    hours: '',
    dlcs: [],
    needDlcs: [],
    buddyTeam: s.buddyTeam ? { n: s.buddyTeam, label: '', color: BUDDY_TEAMS.find(b => b.n === s.buddyTeam)?.color ?? '' } : null,
    occupant: s.fixedMemberId ? { id: s.fixedMemberId, callsign: props.lists.members.find(m => m.id === s.fixedMemberId)?.callsign ?? '?', rank: '', insignia: null } : null,
    mine: false,
    holder: s.fixedMemberId ? { chip: '', fest: true, info: '' } : null,
    noUnlock: false,
    conditionLost: false,
    myUnlock: { label: '', tone: 'muted' },
    action: null,
    label: '',
  }
}
const squadsOf = (g: StoredGroup) => [{ key: '', label: '— ohne Trupp' }, { key: 'L', label: 'Gruppenführung' }, ...g.squads.map(q => ({ key: q.key, label: squadLabel(g, q.key) }))]
function addSquad(g: StoredGroup) {
  const used = new Set(g.squads.map(q => q.key))
  const key = ['V', 'A', 'T3', 'T4', 'T5'].find(k => !used.has(k)) ?? `T${g.squads.length + 1}`
  g.squads.push({ key, name: `Trupp ${g.squads.length + 1}`, note: '' })
}
const CAT_COLOR = { lead: '#E8C468', sup: '#9AA3B2', inf: 'var(--accent)' }
/* Wie die Demo: Teams nach Führung, Infanterie, Unterstützung; Einstellungen je Team aufklappbar */
const sections = computed(() => {
  const all = groups.value.map((g, gi) => ({ g, gi })).filter(x => props.only === undefined || props.only === x.gi)
  if (props.only !== undefined) return [{ key: 'one', label: '', items: all }]
  return [
    { key: 'lead', label: 'Führung & Leitung', items: all.filter(x => groupCategory(x.g) === 'lead') },
    { key: 'inf', label: 'Infanterie', items: all.filter(x => groupCategory(x.g) === 'inf') },
    { key: 'sup', label: 'Unterstützung & Fahrzeuge · bei Bedarf', items: all.filter(x => groupCategory(x.g) === 'sup') },
  ].filter(x => x.items.length)
})
const settingsOpen = ref(new Set<string>())
function toggleSettings(key: string) {
  const n = new Set(settingsOpen.value)
  if (n.has(key)) n.delete(key)
  else n.add(key)
  settingsOpen.value = n
}
/** Slots nach Trupp gegliedert (Gruppenführung, Trupp 1 …), Index bleibt der in der Liste */
function slotBlocks(g: StoredGroup) {
  const keys = ['', 'L', ...g.squads.map(q => q.key)]
  const blocks = keys.map(k => ({
    key: k,
    label: k === '' ? '' : k === 'L' ? 'Gruppenführung' : squadLabel(g, k),
    items: g.slots.map((s, i) => ({ s, i })).filter(x => (keys.includes(x.s.squadKey ?? '') ? (x.s.squadKey ?? '') : '') === k),
  })).filter(b => b.items.length)
  if (blocks.length === 1 && !g.squads.length) blocks[0]!.label = ''
  return blocks
}
</script>

<template>
  <div class="flex flex-col gap-5">
    <div
      v-for="sec in sections"
      :key="sec.key"
    >
      <EuLabel
        v-if="sec.label"
        as="p"
        class="mt-0 mb-2.5 uppercase"
      >
        {{ sec.label }}
      </EuLabel>
      <div class="grid grid-cols-[repeat(auto-fill,minmax(min(100%,340px),1fr))] items-start gap-4">
        <section
          v-for="{ g, gi } in sec.items"
          :key="gi"
          class="min-w-0 rounded-md border border-t-[3px] border-line bg-surface-200 p-4"
          :style="{ borderTopColor: CAT_COLOR[groupCategory(g)] }"
          data-testid="editor-team"
        >
          <div class="mb-3 grid min-w-0 grid-cols-[minmax(0,1fr)_minmax(0,9rem)] gap-2">
            <EuInput
              v-model="g.name"
              size="s"
              class="min-w-0 font-display text-[15px] font-bold uppercase"
              aria-label="Teamname"
            />
            <EuInput
              v-model="g.side"
              as="select"
              size="s"
              class="min-w-0"
              aria-label="Seite"
            >
              <option
                v-for="sd in SIDES"
                :key="sd.value"
                :value="sd.value"
              >
                {{ sd.label }}
              </option>
            </EuInput>
            <EuButton
              size="s"
              class="col-span-2 justify-self-start"
              :aria-expanded="settingsOpen.has(g.key)"
              @click="toggleSettings(g.key)"
            >
              {{ settingsOpen.has(g.key) ? 'Einstellungen schließen' : 'Kommentar & Trupps bearbeiten' }}
            </EuButton>
            <p
              v-if="g.note && !settingsOpen.has(g.key)"
              class="col-span-2 m-0 text-[12px] text-ink-muted"
            >
              {{ g.note }}
            </p>
            <template v-if="settingsOpen.has(g.key)">
              <div class="col-span-2 grid grid-cols-2 gap-2">
                <EuInput
                  v-model="g.kind"
                  as="select"
                  size="s"
                  aria-label="Art"
                >
                  <option
                    v-for="(l, k) in GROUP_KIND_LABELS"
                    :key="k"
                    :value="k"
                  >
                    {{ l }}
                  </option>
                </EuInput>
                <EuInput
                  v-model="g.mode"
                  as="select"
                  size="s"
                  aria-label="Modus"
                >
                  <option value="on">
                    Aktiv
                  </option>
                  <option value="on_demand">
                    Bei Bedarf
                  </option>
                  <option value="off">
                    Aus
                  </option>
                </EuInput>
              </div>
              <EuInput
                v-model="g.note"
                size="s"
                class="col-span-2"
                aria-label="Kommentar zum Team"
                placeholder="Kommentar zum Team (optional)"
              />
              <div class="col-span-2 flex flex-col gap-1.5">
                <div
                  v-for="(q, qi) in g.squads"
                  :key="qi"
                  class="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] gap-1.5"
                >
                  <EuInput
                    v-model="q.name"
                    size="s"
                    :aria-label="`Name Trupp ${qi + 1}`"
                  />
                  <EuInput
                    v-model="q.note"
                    size="s"
                    placeholder="Kommentar"
                    :aria-label="`Kommentar Trupp ${qi + 1}`"
                  />
                  <EuButton
                    size="s"
                    variant="danger"
                    :aria-label="`Trupp ${qi + 1} entfernen`"
                    @click="g.squads.splice(qi, 1)"
                  >
                    ×
                  </EuButton>
                </div>
                <EuButton
                  size="s"
                  variant="ghost"
                  class="self-start"
                  @click="addSquad(g)"
                >
                  + Trupp
                </EuButton>
              </div>
            </template>
          </div>
          <template
            v-for="blk in slotBlocks(g)"
            :key="blk.key"
          >
            <EuLabel
              v-if="blk.label"
              as="p"
              class="mt-2.5 mb-1.5 uppercase"
            >
              {{ blk.label }}
            </EuLabel>
            <ul class="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(130px,1fr))] gap-2 p-0">
              <template
                v-for="{ s, i } in blk.items"
                :key="`${gi}-${i}`"
              >
                <li>
                  <EuSlotTile
                    :tile="tileOf ? tileOf(g, i) : plainTile(g, i)"
                    zeus
                    :editing="editing?.g === gi && editing?.i === i"
                    @edit="editing = editing?.g === gi && editing?.i === i ? null : { g: gi, i }"
                  />
                </li>
                <li
                  v-if="editing?.g === gi && editing?.i === i"
                  class="col-span-full rounded-md border border-line-strong bg-bg p-3"
                  data-testid="slot-editor"
                >
                  <div class="grid grid-cols-2 gap-2">
                    <EuField label="Rolle">
                      <EuInput
                        as="select"
                        size="s"
                        :value="s.roleId"
                        @change="(e: Event) => setRole(s, Number((e.target as HTMLSelectElement).value))"
                      >
                        <option
                          v-for="r in roles"
                          :key="r.id"
                          :value="r.id"
                        >
                          {{ r.name }}
                        </option>
                      </EuInput>
                    </EuField>
                    <EuField label="Bereich">
                      <EuInput
                        v-model.number="s.areaId"
                        as="select"
                        size="s"
                      >
                        <option
                          v-for="a in lists?.areas ?? []"
                          :key="a.id"
                          :value="a.id"
                        >
                          {{ a.code }} · {{ a.name }}
                        </option>
                      </EuInput>
                    </EuField>
                    <EuField label="Trupp">
                      <EuInput
                        v-model="s.squadKey"
                        as="select"
                        size="s"
                      >
                        <option
                          v-for="q in squadsOf(g)"
                          :key="q.key"
                          :value="q.key"
                        >
                          {{ q.label }}
                        </option>
                      </EuInput>
                    </EuField>
                    <EuField label="Buddyteam">
                      <EuInput
                        as="select"
                        size="s"
                        :value="s.buddyTeam ?? ''"
                        @change="(e: Event) => s.buddyTeam = Number((e.target as HTMLSelectElement).value) || null"
                      >
                        <option value="">
                          —
                        </option>
                        <option
                          v-for="b in BUDDY_TEAMS"
                          :key="b.n"
                          :value="b.n"
                        >
                          {{ b.n }} {{ b.name }}
                        </option>
                      </EuInput>
                    </EuField>
                    <EuField label="Bedingung">
                      <EuInput
                        as="select"
                        size="s"
                        :value="condKind(s.condition)"
                        @change="(e: Event) => setCond(s, (e.target as HTMLSelectElement).value as CondKind, g.key)"
                      >
                        <option value="">
                          immer offen
                        </option>
                        <option value="wb">
                          bei Bedarf (Zeus gibt frei)
                        </option>
                        <option value="E">
                          wenn Einsteigerslots belegt
                        </option>
                        <option value="total">
                          ab n Spielern
                        </option>
                        <option value="count">
                          ab n in Team
                        </option>
                        <option value="full">
                          wenn Team(s) voll
                        </option>
                        <option
                          v-if="condKind(s.condition) === 'keep'"
                          value="keep"
                        >
                          {{ conditionLabel(s.condition, groups, roleName) }} (unverändert)
                        </option>
                      </EuInput>
                    </EuField>
                    <EuField
                      v-if="s.condition?.k === 'total' || s.condition?.k === 'count'"
                      label="Offen ab (Spieler)"
                    >
                      <EuInput
                        size="s"
                        type="number"
                        min="1"
                        :value="s.condition.n + 1"
                        @change="(e: Event) => { if (s.condition && 'n' in s.condition) s.condition.n = Math.max(0, Number((e.target as HTMLInputElement).value) - 1) }"
                      />
                    </EuField>
                    <EuField
                      v-if="s.condition?.k === 'count'"
                      label="in Team"
                    >
                      <EuInput
                        v-model="s.condition.group"
                        as="select"
                        size="s"
                      >
                        <option
                          v-for="o in groups"
                          :key="o.key"
                          :value="o.key"
                        >
                          {{ o.name }}
                        </option>
                      </EuInput>
                    </EuField>
                    <div
                      v-if="s.condition?.k === 'full'"
                      class="col-span-2 flex flex-wrap gap-3"
                    >
                      <EuCheckLabel
                        v-for="o in groups.filter(x => x.key !== g.key)"
                        :key="o.key"
                        :model-value="s.condition.teams.includes(o.key)"
                        @update:model-value="toggleTeam(s, o.key)"
                      >
                        {{ o.name }} voll
                      </EuCheckLabel>
                    </div>
                    <EuField label="Fester Inhaber">
                      <EuInput
                        as="select"
                        size="s"
                        :value="s.fixedMemberId ?? ''"
                        @change="(e: Event) => s.fixedMemberId = Number((e.target as HTMLSelectElement).value) || null"
                      >
                        <option value="">
                          — keiner
                        </option>
                        <option
                          v-for="m in lists?.members ?? []"
                          :key="m.id"
                          :value="m.id"
                        >
                          {{ m.callsign }}
                        </option>
                      </EuInput>
                    </EuField>
                    <EuField label="Kommentar">
                      <EuInput
                        v-model="s.note"
                        size="s"
                        placeholder="z. B. sitzt im zweiten Fahrzeug"
                      />
                    </EuField>
                    <div
                      v-if="lists?.dlcs.length"
                      class="col-span-2"
                    >
                      <EuLabel
                        as="p"
                        class="m-0 mb-1.5"
                      >
                        DLC für diesen Slot
                      </EuLabel>
                      <div class="flex flex-wrap gap-x-3 gap-y-1.5">
                        <EuCheckLabel
                          v-for="d in lists.dlcs"
                          :key="d.id"
                          :model-value="s.dlcIds.includes(d.id)"
                          @update:model-value="toggleDlc(s, d.id)"
                        >
                          {{ d.name }}
                        </EuCheckLabel>
                      </div>
                    </div>
                  </div>
                  <div class="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3">
                    <slot
                      name="actions"
                      :group="g"
                      :index="i"
                      :slot-def="s"
                    />
                    <span class="ml-auto flex gap-1.5">
                      <EuButton
                        size="icon"
                        aria-label="Nach vorne"
                        @click="moveSlot(gi, i, -1)"
                      >↑</EuButton>
                      <EuButton
                        size="icon"
                        aria-label="Nach hinten"
                        @click="moveSlot(gi, i, 1)"
                      >↓</EuButton>
                      <EuButton
                        size="s"
                        variant="danger"
                        @click="removeSlot(gi, i)"
                      >Slot löschen</EuButton>
                    </span>
                  </div>
                </li>
              </template>
            </ul>
          </template>
          <div class="mt-3 flex flex-wrap gap-2">
            <EuButton
              size="s"
              variant="accent"
              @click="addSlot(gi)"
            >
              + Slot
            </EuButton>
            <EuButton
              v-if="!g.slots.some((_, i) => occupied?.(slotKey(g.key, i)))"
              size="s"
              variant="danger"
              @click="removeGroup(gi)"
            >
              Team entfernen
            </EuButton>
          </div>
        </section>
      </div>
    </div>
  </div>
</template>
