<script setup lang="ts">
/**
 * Zeus-Modus (ME-19 bis ME-21): Slotliste der Mission bearbeiten. Struktur-Änderungen sammeln sich in einer
 * Arbeitskopie und werden über „Prüfen & speichern“ mit Rückblick auf betroffene Spieler gespeichert.
 * Einteilen, Bestätigen und Entfernen von Spielern wirken sofort.
 */
import type { StoredGroup } from '@eudef/db'
import { BUDDY_TEAMS, conditionLabel, rekeyGroup, slotKey } from '@eudef/domain'
import type { SlotTileData } from '~/components/eu/SlotTile.vue'
import { apiError } from '~/utils/format'

const props = defineProps<{ missionId: number, manageAll: boolean, occupants: Record<string, { callsign: string, fest: boolean, zeusConfirmable: boolean }> }>()
const emit = defineEmits<{ changed: [] }>()
const toast = useToast()

const groups = ref<StoredGroup[]>([])
const limitsOverridden = ref(false)
const base = ref('')
const dirty = computed(() => JSON.stringify([groups.value, limitsOverridden.value]) !== base.value)
defineExpose({ dirty })

const { data: raw, refresh: refreshRaw } = await useFetch(() => `/api/missions/${props.missionId}/slots`, { key: `slots-${props.missionId}` })
const { data: lists, refresh: refreshLists } = await useFetch('/api/missions/wizard', { key: 'mission-wizard' })

watch(raw, (r) => {
  if (!r) return
  groups.value = structuredClone(toRaw(r.groups)) as StoredGroup[]
  limitsOverridden.value = r.limitsOverridden
  base.value = JSON.stringify([groups.value, limitsOverridden.value])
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
const assignPick = ref<number | null>(null)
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
type Review = { fixedMoves?: string[], review: { deleted: { text: string }[], switchedOff: { text: string }[], changed: { text: string }[], added: { text: string }[], other: number, announcement: string }, limitErrors: string[], needsApproval: boolean, approvalIssues: string[] }
const review = ref<Review | null>(null)
const announce = ref(true)
async function check() {
  busy.value = true
  try {
    review.value = await $fetch<Review>(`/api/missions/${props.missionId}/slots`, { method: 'POST', body: { groups: groups.value, limitsOverridden: limitsOverridden.value, preview: true } })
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
    await $fetch(`/api/missions/${props.missionId}/slots`, { method: 'POST', body: { groups: groups.value, limitsOverridden: limitsOverridden.value, announce: announce.value } })
    review.value = null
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
  review.value = null
  listEditor.value?.close()
}

/* Kachel mit Belegung */
function tileOf(g: StoredGroup, i: number): SlotTileData {
  const s = g.slots[i]!
  const key = slotKey(g.key, i)
  const occ = !dirty.value || s.id ? props.occupants[key] ?? null : null
  return {
    key,
    role: roleName(s.roleId),
    note: s.note,
    state: occ ? 'taken' : s.condition ? 'lock' : 'free',
    sub: s.condition ? conditionLabel(s.condition, groups.value, roleName) : '',
    hours: '',
    dlcs: [],
    needDlcs: [],
    buddyTeam: s.buddyTeam ? { n: s.buddyTeam, label: '', color: BUDDY_TEAMS.find(b => b.n === s.buddyTeam)?.color ?? '' } : null,
    occupant: occ ? { id: 0, callsign: occ.callsign, rank: '', insignia: null } : null,
    mine: false,
    holder: occ ? { chip: '', fest: occ.fest, info: '' } : null,
    noUnlock: false,
    conditionLost: false,
    myUnlock: { label: '', tone: 'muted' },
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
      betroffene Spieler werden vorher angezeigt. Einteilen, Bestätigen und Entfernen wirken sofort.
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
      <EuCheckLabel
        v-if="manageAll"
        v-model="limitsOverridden"
      >
        Slotlimits überschreiben (Abweichungen brauchen Genehmigung)
      </EuCheckLabel>
    </div>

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
      @preset-saved="refreshLists()"
    >
      <template #actions="{ group: g, index: i, slotDef: s }">
        <template v-if="!dirty || s.id">
          <template v-if="occupants[slotKey(g.key, i)]">
            <span class="text-[13px] text-ink-soft">Belegt von <strong class="text-ink">{{ occupants[slotKey(g.key, i)]!.callsign }}</strong></span>
            <EuButton
              v-if="occupants[slotKey(g.key, i)]!.zeusConfirmable"
              size="s"
              variant="accent"
              :disabled="busy || dirty"
              @click="zeus({ action: 'confirm', key: slotKey(g.key, i) })"
            >
              Bestätigen (fest)
            </EuButton>
            <EuButton
              size="s"
              variant="danger"
              :disabled="busy || dirty"
              @click="zeus({ action: 'remove', key: slotKey(g.key, i) })"
            >
              Entfernen
            </EuButton>
          </template>
          <EuInput
            v-model.number="assignPick"
            as="select"
            size="s"
            class="w-48"
            aria-label="Spieler einteilen"
            :disabled="dirty"
          >
            <option :value="null">
              Spieler einteilen …
            </option>
            <option
              v-for="m in lists?.members ?? []"
              :key="m.id"
              :value="m.id"
            >
              {{ m.callsign }}
            </option>
          </EuInput>
          <EuButton
            size="s"
            variant="accent"
            :disabled="busy || dirty || !assignPick"
            @click="zeus({ action: 'assign', key: slotKey(g.key, i), memberId: assignPick }); assignPick = null"
          >
            Einteilen
          </EuButton>
          <span
            v-if="dirty"
            class="text-[12px] text-ink-muted"
          >Erst speichern, dann einteilen.</span>
        </template>
      </template>
    </MissionSlotListEditor>

    <div
      v-if="dirty"
      class="sticky bottom-0 z-10 mt-4 flex flex-wrap items-center gap-3 rounded-md border border-accent bg-surface-300 p-3"
      data-testid="zeus-savebar"
    >
      <span class="text-[13px] font-semibold">Ungespeicherte Änderungen an der Slotliste</span>
      <span class="ml-auto flex gap-2">
        <EuButton
          size="s"
          variant="ghost"
          @click="discard"
        >Verwerfen</EuButton>
        <EuButton
          size="s"
          variant="primary"
          :disabled="busy"
          @click="check"
        >Prüfen &amp; speichern</EuButton>
      </span>
    </div>

    <EuCard
      v-if="review"
      label="Änderungen prüfen"
      class="mt-4"
      data-testid="zeus-review"
    >
      <div class="flex flex-col gap-3 p-4 text-[13px]">
        <EuNotice
          v-if="review.limitErrors.length"
          variant="danger"
        >
          Begrenzung überschritten: {{ review.limitErrors.join('; ') }}
        </EuNotice>
        <EuNotice
          v-if="review.needsApproval"
          variant="warn"
          title="Braucht Genehmigung"
        >
          {{ review.approvalIssues.join(' · ') }} – bis zur Genehmigung sind Anmeldung und Slotten gesperrt.
        </EuNotice>
        <div v-if="review.review.deleted.length">
          <EuLabel>Gelöscht</EuLabel>
          <ul class="m-0 mt-1 pl-5 text-danger-text">
            <li
              v-for="(x, n) in review.review.deleted"
              :key="n"
            >
              {{ x.text }}
            </li>
          </ul>
        </div>
        <div v-if="review.review.switchedOff.length">
          <EuLabel>Gruppe ausgeschaltet (besetzt)</EuLabel>
          <ul class="m-0 mt-1 pl-5 text-danger-text">
            <li
              v-for="(x, n) in review.review.switchedOff"
              :key="n"
            >
              {{ x.text }}
            </li>
          </ul>
        </div>
        <div v-if="review.review.changed.length">
          <EuLabel>Geändert (besetzt)</EuLabel>
          <ul class="m-0 mt-1 pl-5 text-gold-text">
            <li
              v-for="(x, n) in review.review.changed"
              :key="n"
            >
              {{ x.text }}
            </li>
          </ul>
        </div>
        <div v-if="review.fixedMoves?.length">
          <EuLabel>Feste Inhaber</EuLabel>
          <ul
            class="m-0 mt-1 pl-5 text-gold-text"
            data-testid="zeus-review-fixed"
          >
            <li
              v-for="(x, n) in review.fixedMoves"
              :key="n"
            >
              {{ x }}
            </li>
          </ul>
        </div>
        <div v-if="review.review.added.length">
          <EuLabel>Neu</EuLabel>
          <ul class="m-0 mt-1 pl-5">
            <li
              v-for="(x, n) in review.review.added"
              :key="n"
            >
              {{ x.text }}
            </li>
          </ul>
        </div>
        <p
          v-if="review.review.other"
          class="m-0 text-ink-muted"
        >
          {{ review.review.other }} weitere Änderung{{ review.review.other === 1 ? '' : 'en' }} (Freigabe, Trupp oder Reihenfolge)
        </p>
        <template v-if="review.review.announcement">
          <pre class="m-0 whitespace-pre-wrap rounded-sm border border-line bg-bg p-3 font-mono text-[12px] text-ink-soft">{{ review.review.announcement }}</pre>
          <EuCheckLabel v-model="announce">
            Im Discord ankündigen (bis zum Discord-Bot nur im Missionsverlauf)
          </EuCheckLabel>
        </template>
        <div class="flex gap-2">
          <EuButton
            variant="primary"
            size="s"
            :disabled="busy || review.limitErrors.length > 0"
            data-testid="zeus-save"
            @click="save"
          >
            {{ review.review.announcement && announce ? 'Speichern & im Discord ankündigen' : 'Speichern' }}
          </EuButton>
          <EuButton
            size="s"
            @click="review = null"
          >
            Zurück
          </EuButton>
        </div>
      </div>
    </EuCard>
  </div>
</template>
