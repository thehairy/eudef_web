<script setup lang="ts">
/**
 * Zeus-Modus (ME-19 bis ME-21): Slotliste der Mission bearbeiten. Struktur-Änderungen sammeln sich in einer
 * Arbeitskopie und werden über „Prüfen & speichern“ mit Rückblick auf betroffene Spieler gespeichert.
 * Einteilen (mit oder ohne „Fester Slot“), Bestätigen und Entfernen von Spielern wirken sofort; der feste Inhaber
 * wird nur dort gesetzt, nicht mehr im Strukturformular des Slots. Dort lässt sich auch ein Gast (Nicht-Mitglied) per
 * Freitext eintragen.
 */
import type { StoredGroup } from '@eudef/db'
import { BUDDY_TEAMS, conditionLabel, rekeyGroup, slotKey } from '@eudef/domain'
import type { SlotTileData } from '~/components/eu/SlotTile.vue'
import type { ZeusReviewData } from '~/components/mission/ZeusReview.vue'
import { apiError } from '~/utils/format'

const props = defineProps<{ missionId: number, canApprove?: boolean, occupants: Record<string, { id: number, callsign: string, fest: boolean, zeusConfirmable: boolean, guest?: boolean, mark?: SlotTileData['mark'] }> }>()
const emit = defineEmits<{ changed: [] }>()
const toast = useToast()

const groups = ref<StoredGroup[]>([])
const limitsOverridden = ref(false)
const limitsFree = ref(false)
const base = ref('')
const dirty = computed(() => JSON.stringify([groups.value, limitsOverridden.value, limitsFree.value]) !== base.value)
defineExpose({ dirty })

const { data: raw, refresh: refreshRaw } = await useFetch(() => `/api/missions/${props.missionId}/slots`, { key: `slots-${props.missionId}` })
const { data: lists, refresh: refreshLists } = await useFetch('/api/missions/wizard', { key: 'mission-wizard' })

watch(raw, (r) => {
  if (!r) return
  groups.value = structuredClone(toRaw(r.groups)) as StoredGroup[]
  limitsOverridden.value = r.limitsOverridden
  limitsFree.value = r.limitsFree
  base.value = JSON.stringify([groups.value, limitsOverridden.value, limitsFree.value])
}, { immediate: true })
const listEditor = ref<{ close: () => void } | null>(null)
const roleName = (id: number) => lists.value?.roles.find(r => r.id === id)?.name ?? '?'
const busy = ref(false)

function addGroup(e: Event) {
  const el = e.target as HTMLSelectElement
  const v = el.value
  el.value = ''
  if (!v) return
  const used = new Set(groups.value.map(g => g.key))
  let g: StoredGroup
  if (v === '__empty') g = { key: 'team', name: 'Neues Team', kind: 'gruppe', side: 'BLUFOR', mode: 'on', isOpen: false, note: '', squads: [], slots: [] }
  else {
    const p = lists.value?.presets.find(x => String(x.id) === v)
    if (!p) return
    g = structuredClone(toRaw(p)) as StoredGroup
    delete g.id
    for (const s of g.slots) delete s.id
  }
  let key = g.key
  for (let n = 2; used.has(key); n++) key = `${g.key}${n}`
  groups.value.push(rekeyGroup(g, key))
}

/* Spieler einteilen, bestätigen, entfernen (sofort) */
async function zeus(body: Record<string, unknown>) {
  busy.value = true
  try {
    await $fetch(`/api/missions/${props.missionId}/zeus`, { method: 'POST', body })
    emit('changed')
    await refreshRaw()
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = false
  }
}

/* Prüfen & speichern */
const review = ref<ZeusReviewData | null>(null)
const announce = ref(true)
/* Kommentar für die Genehmigung (nur sichtbar, wenn die Änderung eine braucht) */
const approvalNote = ref('')
/* Wer nach dem Prüfen weiter ändert, muss neu prüfen: sonst passt der Rückblick nicht mehr zum Stand */
watch([groups, limitsOverridden, limitsFree], () => (review.value = null), { deep: true })
async function check() {
  busy.value = true
  try {
    review.value = await $fetch<ZeusReviewData>(`/api/missions/${props.missionId}/slots`, { method: 'POST', body: { groups: groups.value, limitsOverridden: limitsOverridden.value, limitsFree: limitsFree.value, preview: true } })
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = false
  }
}
async function save() {
  busy.value = true
  try {
    await $fetch(`/api/missions/${props.missionId}/slots`, { method: 'POST', body: { groups: groups.value, limitsOverridden: limitsOverridden.value, limitsFree: limitsFree.value, announce: announce.value, approvalNote: review.value?.needsApproval ? approvalNote.value : '' } })
    review.value = null
    approvalNote.value = ''
    listEditor.value?.close()
    toast.add({ title: 'Slotliste gespeichert.', color: 'success' })
    await refreshRaw()
    emit('changed')
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = false
  }
}
function discard() {
  if (!raw.value) return
  groups.value = structuredClone(toRaw(raw.value.groups)) as StoredGroup[]
  limitsOverridden.value = raw.value.limitsOverridden
  limitsFree.value = raw.value.limitsFree
  review.value = null
  listEditor.value?.close()
}

/* Kachel mit Belegung */
function tileOf(g: StoredGroup, i: number): SlotTileData {
  const s = g.slots[i]!
  const key = slotKey(g.key, i)
  const occ = !dirty.value || s.id ? props.occupants[key] ?? null : null
  const reservedFor = s.fixedMemberId ? lists.value?.members.find(m => m.id === s.fixedMemberId)?.callsign ?? 'Ehemaliges Mitglied' : ''
  return {
    key,
    role: roleName(s.roleId),
    note: s.note,
    state: occ ? 'taken' : s.condition || reservedFor ? 'lock' : 'free',
    sub: !occ && reservedFor ? `reserviert für ${reservedFor}` : s.condition ? conditionLabel(s.condition, groups.value, roleName) : '',
    hours: '',
    dlcs: [],
    needDlcs: [],
    buddyTeam: s.buddyTeam ? { n: s.buddyTeam, label: '', color: BUDDY_TEAMS.find(b => b.n === s.buddyTeam)?.color ?? '' } : null,
    occupant: occ ? { id: 0, callsign: occ.callsign, rank: '', insignia: null } : null,
    mine: false,
    guest: !!occ?.guest,
    holder: occ ? { chip: '', fest: occ.fest, info: '' } : null,
    noUnlock: false,
    conditionLost: false,
    myUnlock: { label: '', tone: 'muted' },
    // Freigabe-Marke nur zum gespeicherten Stand (ungespeicherte Rollenwechsel würden sonst eine falsche Stufe zeigen)
    mark: occ && !dirty.value ? occ.mark ?? null : null,
    action: null,
    label: '',
  }
}
</script>

<template>
  <div data-testid="zeus-editor">
    <EuNotice
      variant="info"
      class="mb-4"
    >
      Zeus-Modus: Klick auf einen Slot öffnet die Bearbeitung. Struktur-Änderungen speicherst du gesammelt über „Prüfen &amp; speichern“;
      betroffene Spieler werden vorher angezeigt. Einteilen (auch als fester Slot), Bestätigen und Entfernen wirken sofort.
    </EuNotice>
    <div class="mb-4 flex flex-wrap items-center gap-3">
      <EuInput
        value=""
        as="select"
        size="s"
        aria-label="Team hinzufügen"
        class="w-64"
        @change="addGroup"
      >
        <option value="">
          + Team hinzufügen …
        </option>
        <option value="__empty">
          Leeres Team
        </option>
        <option
          v-for="p in (lists?.presets ?? []).filter(x => x.kind !== 'trupp')"
          :key="p.id"
          :value="String(p.id)"
        >
          {{ p.own ? 'Eigenes Preset' : 'Preset' }}: {{ p.name }} ({{ p.slots.length }} Slots)
        </option>
      </EuInput>
    </div>
    <MissionSlotSettings
      v-model:overridden="limitsOverridden"
      v-model:free="limitsFree"
      :can-approve="!!canApprove"
      :free-approved="!!raw?.limitsFreeApproved && limitsFree"
      :advisory="!!raw?.limitsAdvisory"
      class="mb-4"
    />

    <MissionSlotListEditor
      v-if="lists"
      ref="listEditor"
      v-model="groups"
      :lists="lists"
      :limits-overridden="limitsOverridden"
      :occupied="(k: string) => !!occupants[k]"
      :tile-of="tileOf"
      :presets="lists.presets"
      :can-own="lists.canOwn"
      hide-fixed
      @preset-saved="refreshLists()"
    >
      <template #actions="{ group: g, index: i, slotDef: s }">
        <MissionZeusSlotAssign
          :key="slotKey(g.key, i)"
          :members="lists.members"
          :occupant="!dirty || s.id ? occupants[slotKey(g.key, i)] ?? null : null"
          :fixed-id="s.fixedMemberId"
          :busy="busy"
          :locked="dirty || !s.id"
          :allowed="raw?.assignable ? raw.assignable[s.roleId] ?? [] : null"
          @assign="(memberId: number, fixed: boolean) => zeus({ action: 'assign', key: slotKey(g.key, i), memberId, fixed })"
          @confirm="zeus({ action: 'confirm', key: slotKey(g.key, i) })"
          @remove="zeus({ action: 'remove', key: slotKey(g.key, i) })"
          @guest="(name: string) => zeus({ action: 'guest', key: slotKey(g.key, i), name })"
        />
      </template>
    </MissionSlotListEditor>

    <div
      v-if="dirty"
      class="sticky bottom-0 z-10 mt-4 flex max-h-[80vh] flex-col rounded-md border border-accent bg-surface-300"
      data-testid="zeus-savebar"
    >
      <div class="flex flex-wrap items-center gap-3 p-3">
        <span class="text-[13px] font-semibold">{{ review ? 'Änderungen prüfen' : 'Ungespeicherte Änderungen an der Slotliste' }}</span>
        <span class="ml-auto flex gap-2">
          <EuButton
            size="s"
            variant="ghost"
            @click="discard"
          >Verwerfen</EuButton>
          <EuButton
            v-if="!review"
            size="s"
            variant="primary"
            :disabled="busy"
            @click="check"
          >Prüfen &amp; speichern</EuButton>
        </span>
      </div>
      <!-- Rückblick direkt in der mitlaufenden Leiste: unter einer langen Slotliste wäre er nicht zu sehen -->
      <div
        v-if="review"
        class="min-h-0 overflow-y-auto border-t border-line"
        data-testid="zeus-review"
      >
        <MissionZeusReview
          v-model:announce="announce"
          v-model:approval-note="approvalNote"
          :data="review"
          :groups="groups"
          :busy="busy"
          @save="save"
          @back="review = null"
        />
      </div>
    </div>
  </div>
</template>
