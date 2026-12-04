<script setup lang="ts">
/**
 * Eckdaten einer Mission (Assistent Schritt 1 und „Event-Details bearbeiten“): Art, Titel, Datum und Zeiten,
 * Uptiering, Anmeldung ab, Karte (Katalog oder Freitext), Loadout, Pflicht-DLCs, Zeus, Missionsbauer, Ausbildung.
 */
import { dlcWarning, EVENT_TYPES, type EventType } from '@eudef/domain'

export interface DetailsModel {
  type: EventType
  title: string
  date: string
  start: string
  end: string
  up1: string
  up2: string
  signupOpensAt: string
  mapId: number | null
  mapName: string
  loadoutId: number | null
  dlcIds: number[]
  zeusIds: number[]
  builderId: number | null
  training: { areaId: number, trainerId: number | null, contents: string[] } | null
}

const model = defineModel<DetailsModel>({ required: true })
const props = defineProps<{
  lists: {
    maps: { id: number, name: string }[]
    loadouts: { id: number, name: string }[]
    dlcs: { id: number, name: string }[]
    members: { id: number, callsign: string }[]
    areas: { id: number, code: string, name: string }[]
  }
}>()

const mapChoice = computed({
  get: () => (model.value.mapId ? String(model.value.mapId) : model.value.mapName ? '__free' : ''),
  set: (v: string) => {
    if (v === '__free') model.value.mapId = null
    else {
      model.value.mapId = Number(v) || null
      model.value.mapName = ''
    }
  },
})
const freeMap = computed(() => mapChoice.value === '__free')
const zeusExtra = computed({
  get: () => model.value.zeusIds.slice(1),
  set: (v: number[]) => (model.value.zeusIds = [model.value.zeusIds[0] ?? 0, ...v].filter(Boolean)),
})
const mainZeus = computed({
  get: () => model.value.zeusIds[0] ?? null,
  set: (v: number | null) => (model.value.zeusIds = [v ?? 0, ...model.value.zeusIds.slice(1).filter(x => x !== v)].filter(Boolean)),
})
function toggle(list: number[], id: number) {
  return list.includes(id) ? list.filter(x => x !== id) : [...list, id]
}
watch(() => model.value.type, (t) => {
  if (t === 'training' && !model.value.training) model.value.training = { areaId: props.lists.areas[0]?.id ?? 0, trainerId: model.value.zeusIds[0] ?? null, contents: [] }
})
const contents = computed({
  get: () => model.value.training?.contents.join('\n') ?? '',
  set: (v: string) => {
    if (model.value.training) model.value.training.contents = v.split('\n')
  },
})
const warn = computed(() => dlcWarning(model.value.type, model.value.dlcIds.length))
</script>

<template>
  <div class="grid grid-cols-2 gap-4 max-md:grid-cols-1">
    <EuField label="Art">
      <div class="flex flex-wrap gap-2">
        <button
          v-for="t in EVENT_TYPES"
          :key="t.key"
          type="button"
          class="min-h-9 cursor-pointer rounded-sm border px-3 font-mono text-[11px] uppercase tracking-[0.08em]"
          :aria-pressed="model.type === t.key"
          :style="model.type === t.key ? { background: t.color, borderColor: t.color, color: '#0B0D10' } : { borderColor: t.color, color: t.color, background: 'transparent' }"
          @click="model.type = t.key"
        >
          {{ t.label }}
        </button>
      </div>
    </EuField>
    <EuField label="Titel *">
      <EuInput
        v-model="model.title"
        data-testid="mission-title"
        placeholder="z. B. Operation Muster"
      />
    </EuField>
    <EuField label="Datum *">
      <EuInput
        v-model="model.date"
        type="date"
        data-testid="mission-date"
      />
    </EuField>
    <div class="grid grid-cols-2 gap-3">
      <EuField label="Beginn *">
        <EuInput
          v-model="model.start"
          type="time"
        />
      </EuField>
      <EuField
        label="Ende *"
        hint="Vor Beginn = nächster Tag"
      >
        <EuInput
          v-model="model.end"
          type="time"
        />
      </EuField>
    </div>
    <EuField label="Karte *">
      <EuInput
        v-model="mapChoice"
        as="select"
        data-testid="mission-map"
      >
        <option value="">
          Karte wählen …
        </option>
        <option
          v-for="m in lists.maps"
          :key="m.id"
          :value="String(m.id)"
        >
          {{ m.name }}
        </option>
        <option value="__free">
          Andere Karte (Freitext)
        </option>
      </EuInput>
      <EuInput
        v-if="freeMap"
        v-model="model.mapName"
        placeholder="Name der Karte"
        aria-label="Name der Karte"
      />
    </EuField>
    <EuField label="Loadout">
      <EuInput
        v-model.number="model.loadoutId"
        as="select"
      >
        <option :value="null">
          — keins
        </option>
        <option
          v-for="l in lists.loadouts"
          :key="l.id"
          :value="l.id"
        >
          {{ l.name }}
        </option>
      </EuInput>
    </EuField>
    <EuField label="Hauptzeus *">
      <EuInput
        v-model.number="mainZeus"
        as="select"
        data-testid="mission-zeus"
      >
        <option :value="null">
          Hauptzeus wählen …
        </option>
        <option
          v-for="m in lists.members"
          :key="m.id"
          :value="m.id"
        >
          {{ m.callsign }}
        </option>
      </EuInput>
    </EuField>
    <EuField label="Missionsbauer">
      <EuInput
        v-model.number="model.builderId"
        as="select"
      >
        <option :value="null">
          — keiner
        </option>
        <option
          v-for="m in lists.members"
          :key="m.id"
          :value="m.id"
        >
          {{ m.callsign }}
        </option>
      </EuInput>
    </EuField>
    <EuField
      label="Weitere Zeus"
      class="col-span-2 max-md:col-span-1"
    >
      <div class="flex max-h-28 flex-wrap gap-x-3 gap-y-1.5 overflow-auto rounded-md border border-line-control p-2">
        <EuCheckLabel
          v-for="m in lists.members.filter(x => x.id !== mainZeus)"
          :key="m.id"
          :model-value="zeusExtra.includes(m.id)"
          @update:model-value="zeusExtra = toggle(zeusExtra, m.id)"
        >
          {{ m.callsign }}
        </EuCheckLabel>
      </div>
    </EuField>
    <EuField
      label="1st UP"
      hint="Leer = 3 Tage vorher 19:00"
    >
      <EuInput
        v-model="model.up1"
        type="datetime-local"
      />
    </EuField>
    <EuField
      label="2nd UP"
      hint="Leer = 1 Tag vorher 19:00"
    >
      <EuInput
        v-model="model.up2"
        type="datetime-local"
      />
    </EuField>
    <EuField
      label="Anmeldung (Slots) öffnet"
      hint="Leer = sofort"
    >
      <EuInput
        v-model="model.signupOpensAt"
        type="datetime-local"
      />
    </EuField>
    <EuField
      label="Pflicht-DLCs"
      class="col-span-2 max-md:col-span-1"
    >
      <div class="flex flex-wrap gap-x-3 gap-y-1.5">
        <EuCheckLabel
          v-for="d in lists.dlcs"
          :key="d.id"
          :model-value="model.dlcIds.includes(d.id)"
          @update:model-value="model.dlcIds = toggle(model.dlcIds, d.id)"
        >
          {{ d.name }}
        </EuCheckLabel>
      </div>
      <EuNotice
        v-if="warn"
        variant="warn"
        class="mt-2"
      >
        {{ warn }}
      </EuNotice>
    </EuField>
    <template v-if="model.type === 'training' && model.training">
      <EuField label="Ausbildungsbereich *">
        <EuInput
          v-model.number="model.training.areaId"
          as="select"
        >
          <option
            v-for="a in lists.areas"
            :key="a.id"
            :value="a.id"
          >
            {{ a.code }} · {{ a.name }}
          </option>
        </EuInput>
      </EuField>
      <EuField label="Ausbilder">
        <EuInput
          v-model.number="model.training.trainerId"
          as="select"
        >
          <option :value="null">
            — Hauptzeus
          </option>
          <option
            v-for="m in lists.members"
            :key="m.id"
            :value="m.id"
          >
            {{ m.callsign }}
          </option>
        </EuInput>
      </EuField>
      <EuField
        label="Inhalte (eine Zeile je Punkt)"
        class="col-span-2 max-md:col-span-1"
      >
        <EuInput
          v-model="contents"
          as="textarea"
          rows="3"
        />
      </EuField>
    </template>
  </div>
</template>
