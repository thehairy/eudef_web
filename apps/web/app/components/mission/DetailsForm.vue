<script setup lang="ts">
/**
 * Eckdaten einer Mission, aufgebaut wie die Demo:
 * - `create` (Assistent, Schritt 1): Titel, Typ, Datum/Beginn/Ende, Anmeldung öffnet, Karte, Loadout, Hauptzeus,
 *   Missionsbauer, Modset-Version, Gameserver, zusätzliche DLCs. Weitere Zeus setzt man nicht hier, sondern als feste Besetzung eines Zeus-Slots.
 * - `edit` („Event-Details bearbeiten“): Titel, Art, Datum, Beginn, Ende, Anmeldung öffnet, Karte, Loadout, DLCs.
 *   Neues Datum oder neuer Beginn verschiebt die UPs (leer = Standard relativ zum Beginn, Adminpanel › Missionen › Einstellungen). Die Ausbildung kommt bei `edit`
 *   mit, im Assistenten als eigene Karte.
 * 1st/2nd UP stehen nur in der Zusammenfassung. Unten der „Ablauf des Abends“ für die Gastansicht (Standard oder eigener).
 */
import { dlcWarning, EVENT_TYPES, type EventType, mayUseMissionType, type ScheduleStep } from '@eudef/domain'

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
  /** Leer = immer die aktuelle Modset-Version */
  modsetVersion: string
  /** Arma-3-Server (Verbindungen › Gameserver); null = Standard-Server; fehlt in alten Entwürfen */
  gameServerId?: number | null
  /** Eigene Discord-Texte (fehlen in alten Entwürfen) */
  announceNote?: string
  reminderNote?: string
  reminder2Note?: string
  dlcIds: number[]
  zeusIds: number[]
  builderId: number | null
  /** `skills` = LMS-Skills für „bestanden“ nach dem AAR (fehlt in alten Entwürfen) */
  training: { areaId: number, trainerId: number | null, contents: string[], skills?: { projectId: string, skillId: string, name: string }[] } | null
  /** Eigener Ablauf des Abends; null = Standard aus der Landingpage */
  schedule: ScheduleStep[] | null
}

const model = defineModel<DetailsModel>({ required: true })
const props = withDefaults(defineProps<{
  lists: {
    maps: { id: number, name: string, biome?: string | null, image?: string | null }[]
    loadouts: { id: number, name: string }[]
    modsetVersions?: { version: string, current: boolean }[]
    gameservers?: { id: number, name: string, note: string, isDefault: boolean, disabled: boolean }[]
    dlcs: { id: number, name: string }[]
    members: { id: number, callsign: string }[]
    areas: { id: number, code: string, name: string }[]
    /** Standard-Ablauf des Abends aus der Landingpage */
    scheduleDefault?: ScheduleStep[]
  }
  variant?: 'create' | 'edit'
  /** Funktionen des Nutzers: Ausbildung und Manöver nur mit eigener Funktion (FED-8); fehlt = alle Typen */
  permissions?: readonly string[]
  /** Datum aus dem Kalender (WUN-49): fest, ändern nur dort per Verschieben */
  lockDate?: boolean
}>(), { variant: 'create', permissions: undefined, lockDate: false })

/* Gesperrte Typen ausblenden; der mitgebrachte Typ (Entwurf, Kopie, bestehende Mission) bleibt sichtbar */
const initialType = model.value.type
const mayType = (t: EventType) => !props.permissions || mayUseMissionType(props.permissions, t)
const types = computed(() => EVENT_TYPES.filter(t => mayType(t.key) || t.key === initialType))
/* Im Assistenten immer, beim Bearbeiten nur nach einem Wechsel: der Server lehnt den Typ ab */
const typeLocked = computed(() => !mayType(model.value.type) && (props.variant === 'create' || model.value.type !== initialType))

const uid = useId()
/* Gameserver: leer = Standard-Server; ausgeblendete nur, wenn die Mission ihn schon hat */
const gameservers = computed(() => (props.lists.gameservers ?? []).filter(g => !g.disabled || g.id === model.value.gameServerId))
const defaultServer = computed(() => props.lists.gameservers?.find(g => g.isDefault && !g.disabled) ?? null)
const serverChoice = computed({
  get: () => (model.value.gameServerId ? String(model.value.gameServerId) : ''),
  set: (v: string) => {
    model.value.gameServerId = v ? Number(v) : null
  },
})
const serverNote = computed(() => {
  const id = model.value.gameServerId ?? defaultServer.value?.id
  return props.lists.gameservers?.find(g => g.id === id)?.note || 'Adresse, Port und Passwort sehen Mitglieder ab einer Stunde vor Beginn auf der Missionsseite.'
})
/* Freitext als eigener Zustand: direkt nach der Wahl ist mapName noch leer, sonst fiele die Auswahl sofort auf „keine“ zurück */
const freeMode = ref(!model.value.mapId && !!model.value.mapName)
watch(() => [model.value.mapId, model.value.mapName] as const, ([id, name]) => {
  if (id) freeMode.value = false
  else if (name) freeMode.value = true
})
const mapChoice = computed({
  get: () => (model.value.mapId ? String(model.value.mapId) : freeMode.value ? '__free' : ''),
  set: (v: string) => {
    if (v === '__free') {
      freeMode.value = true
      model.value.mapId = null
    }
    else {
      freeMode.value = false
      model.value.mapId = Number(v) || null
      model.value.mapName = ''
    }
  },
})
/* Alte Entwürfe kennen die Felder noch nicht */
const announceNote = computed({
  get: () => model.value.announceNote ?? '',
  set: (v: string) => {
    model.value.announceNote = v
  },
})
const reminderNote = computed({
  get: () => model.value.reminderNote ?? '',
  set: (v: string) => {
    model.value.reminderNote = v
  },
})
const reminder2Note = computed({
  get: () => model.value.reminder2Note ?? '',
  set: (v: string) => {
    model.value.reminder2Note = v
  },
})
const currentModset = computed(() => props.lists.modsetVersions?.find(v => v.current)?.version ?? '')
const freeMap = computed(() => mapChoice.value === '__free')
const mainZeus = computed({
  get: () => model.value.zeusIds[0] ?? null,
  set: (v: number | null) => (model.value.zeusIds = v ? [v] : []),
})
watch(() => model.value.type, (t) => {
  if (t === 'training' && !model.value.training) model.value.training = { areaId: props.lists.areas[0]?.id ?? 0, trainerId: model.value.zeusIds[0] ?? null, contents: [], skills: [] }
})
/* Neues Datum oder neuer Beginn: UPs wieder auf den Standard (relativ zum Beginn, Missions-Einstellungen) */
watch(() => `${model.value.date} ${model.value.start}`, (now, before) => {
  if (before && now !== before) {
    model.value.up1 = ''
    model.value.up2 = ''
  }
})
const dlcName = (id: number) => props.lists.dlcs.find(d => d.id === id)?.name ?? '?'
function addDlc(e: Event) {
  const el = e.target as HTMLSelectElement
  const id = Number(el.value)
  el.value = ''
  if (id && !model.value.dlcIds.includes(id)) model.value.dlcIds = [...model.value.dlcIds, id]
}
const warn = computed(() => dlcWarning(model.value.type, model.value.dlcIds.length))
</script>

<template>
  <div
    class="grid gap-x-4 gap-y-4"
    :class="variant === 'edit' ? 'grid-cols-5 max-lg:grid-cols-2 max-sm:grid-cols-1' : 'grid-cols-2 max-md:grid-cols-1'"
  >
    <EuField
      :label="variant === 'edit' ? 'Titel' : 'Titel der Mission'"
      required
      class="col-span-2 max-sm:col-span-1"
    >
      <EuInput
        v-model="model.title"
        data-testid="mission-title"
        placeholder="z. B. Operation Muster"
      />
    </EuField>

    <EuField
      v-if="variant === 'edit'"
      label="Art"
      required
    >
      <EuInput
        v-model="model.type"
        as="select"
      >
        <option
          v-for="t in types"
          :key="t.key"
          :value="t.key"
        >
          {{ t.label.toUpperCase() }}
        </option>
      </EuInput>
    </EuField>
    <!-- kein <label>: darin läge ein Klick auf die Beschriftung auf dem ersten Knopf -->
    <div
      v-else
      class="col-span-2 flex flex-col gap-1.5 text-[13px] text-ink-muted max-md:col-span-1"
      role="group"
      aria-labelledby="mission-type-label"
    >
      <span id="mission-type-label">Typ<EuFieldMark required /></span>
      <div class="flex flex-wrap gap-2">
        <!-- Farbe der Art: gewählt gefüllt, sonst als Kante links (datengetrieben) -->
        <button
          v-for="t in types"
          :key="t.key"
          type="button"
          class="min-h-10 cursor-pointer rounded-sm border border-l-[3px] border-line-control bg-bg px-3.5 font-mono text-[12px] uppercase tracking-[0.12em] text-ink-soft"
          :aria-pressed="model.type === t.key"
          :style="model.type === t.key ? { background: t.color, borderColor: t.color, color: '#0B0D10' } : { borderLeftColor: t.color }"
          @click="model.type = t.key"
        >
          {{ t.label }}
        </button>
      </div>
      <span
        v-if="typeLocked"
        class="text-danger-text"
        data-testid="mission-type-locked"
      >Für den Typ {{ EVENT_TYPES.find(x => x.key === model.type)?.label }} fehlt dir die Funktion „{{ model.type === 'training' ? 'Ausbildungen erstellen' : 'Manöver erstellen' }}“. Bitte einen anderen Typ wählen.</span>
    </div>

    <EuField
      label="Datum"
      required
    >
      <EuInput
        v-model="model.date"
        type="date"
        :disabled="lockDate"
        :title="lockDate ? 'Datum aus dem Kalender; ändern im Kalender per Verschieben' : undefined"
        data-testid="mission-date"
      />
    </EuField>
    <div
      v-if="variant === 'create'"
      class="grid grid-cols-2 gap-4"
    >
      <EuField
        label="Beginn"
        required
      >
        <EuInput
          v-model="model.start"
          type="time"
        />
      </EuField>
      <EuField
        label="Ende"
        required
      >
        <EuInput
          v-model="model.end"
          type="time"
        />
      </EuField>
    </div>
    <template v-else>
      <EuField
        label="Beginn"
        required
      >
        <EuInput
          v-model="model.start"
          type="time"
        />
      </EuField>
      <EuField
        label="Ende"
        required
      >
        <EuInput
          v-model="model.end"
          type="time"
        />
      </EuField>
    </template>

    <EuField
      label="Anmeldung (Slots) öffnet"
      optional
      :hint="variant === 'create' ? 'Leer = sofort mit der Veröffentlichung. Zu- und Absagen geht immer; Slots erst ab diesem Zeitpunkt.' : undefined"
    >
      <EuInput
        v-model="model.signupOpensAt"
        type="datetime-local"
      />
    </EuField>
    <!-- Kein <label>: die Auswahlliste enthält eigene Bedienelemente -->
    <div class="flex flex-col gap-1.5 text-[13px] text-ink-muted">
      <span :id="`${uid}-map`">Karte<EuFieldMark required /></span>
      <MissionMapPicker
        v-model="mapChoice"
        :maps="lists.maps"
        :labelledby="`${uid}-map`"
      />
      <EuInput
        v-if="freeMap"
        v-model="model.mapName"
        placeholder="Name der Karte"
        aria-label="Name der Karte"
      />
    </div>
    <EuField
      :label="variant === 'edit' ? 'Loadout' : 'Loadout / Flagge'"
      optional
    >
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

    <EuField
      label="Modset-Version"
      optional
    >
      <EuInput
        v-model="model.modsetVersion"
        as="select"
        data-testid="mission-modset-version"
      >
        <option value="">
          Immer die aktuelle{{ currentModset ? ` (jetzt ${currentModset})` : '' }}
        </option>
        <option
          v-for="v in lists.modsetVersions ?? []"
          :key="v.version"
          :value="v.version"
        >
          {{ v.version }}{{ v.current ? ' · aktuell' : '' }}
        </option>
        <option
          v-if="model.modsetVersion && !(lists.modsetVersions ?? []).some(v => v.version === model.modsetVersion)"
          :value="model.modsetVersion"
        >
          {{ model.modsetVersion }} (nicht mehr vorhanden)
        </option>
      </EuInput>
    </EuField>

    <EuField
      v-if="gameservers.length"
      label="Gameserver"
      optional
      :hint="serverNote"
    >
      <EuInput
        v-model="serverChoice"
        as="select"
        data-testid="mission-gameserver"
      >
        <option value="">
          Standard{{ defaultServer ? ` (${defaultServer.name})` : '' }}
        </option>
        <option
          v-for="g in gameservers"
          :key="g.id"
          :value="String(g.id)"
        >
          {{ g.name }}{{ g.disabled ? ' (ausgeblendet)' : '' }}
        </option>
      </EuInput>
    </EuField>

    <template v-if="variant === 'create'">
      <EuField
        label="Hauptzeus"
        required
      >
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
      <EuField
        label="Missionsbauer"
        optional
      >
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
    </template>

    <div
      class="flex flex-col gap-1.5 text-[13px] text-ink-muted"
      :class="variant === 'edit' ? 'col-span-5 max-lg:col-span-2 max-sm:col-span-1' : ''"
      role="group"
      aria-labelledby="mission-dlc-label"
    >
      <span id="mission-dlc-label">Zusätzliche DLCs<EuFieldMark optional /></span>
      <div
        class="flex flex-wrap items-center gap-2"
        data-testid="mission-dlcs"
      >
        <span
          v-if="!model.dlcIds.length"
          class="text-[13px] text-ink-muted"
        >keine</span>
        <span
          v-for="id in model.dlcIds"
          :key="id"
          class="inline-flex min-h-9 items-center gap-2.5 rounded-sm border border-line-control bg-bg px-2.5 font-mono text-[12px] text-rule-text"
        >
          {{ dlcName(id) }}
          <button
            type="button"
            class="cursor-pointer border-0 bg-transparent p-0 text-[13px] text-danger-text"
            :aria-label="`${dlcName(id)} entfernen`"
            @click="model.dlcIds = model.dlcIds.filter(x => x !== id)"
          >×</button>
        </span>
        <EuInput
          value=""
          as="select"
          class="w-44"
          aria-label="DLC hinzufügen"
          @change="addDlc"
        >
          <option value="">
            + DLC hinzufügen …
          </option>
          <option
            v-for="d in lists.dlcs.filter(x => !model.dlcIds.includes(x.id))"
            :key="d.id"
            :value="String(d.id)"
          >
            {{ d.name }}
          </option>
        </EuInput>
      </div>
      <EuNotice
        v-if="warn"
        variant="warn"
        class="mt-2"
      >
        {{ warn }}
      </EuNotice>
      <span class="text-[12px] text-ink-dim">Jeder muss bei der Zusage bestätigen, dass er sie besitzt. DLCs nur für einzelne Slots stellst du im Slot ein.</span>
    </div>

    <MissionScheduleField
      v-model="model.schedule"
      :defaults="lists.scheduleDefault ?? []"
      :start="model.start"
      :end="model.end"
      class="border-t border-line pt-4"
      :class="variant === 'edit' ? 'col-span-5 max-lg:col-span-2 max-sm:col-span-1' : 'col-span-2 max-md:col-span-1'"
    />

    <div
      class="grid grid-cols-2 gap-4 border-t border-line pt-4 max-md:grid-cols-1"
      :class="variant === 'edit' ? 'col-span-5 max-lg:col-span-2 max-sm:col-span-1' : 'col-span-2 max-md:col-span-1'"
    >
      <EuField
        label="Discord: Ankündigungstext"
        optional
        hint="Steht in der ersten Nachricht im Missions-Channel und bei „Anmeldung offen“ (Platzhalter {hinweis})."
      >
        <EuInput
          v-model="announceNote"
          as="textarea"
          rows="3"
          maxlength="1000"
          data-testid="mission-announce-note"
        />
      </EuField>
      <EuField
        label="Discord: Erinnerung zum 1st UP"
        optional
        hint="Steht im Post zum 1st UP (Platzhalter {erinnerung})."
      >
        <EuInput
          v-model="reminderNote"
          as="textarea"
          rows="3"
          maxlength="1000"
          data-testid="mission-reminder-note"
        />
      </EuField>
      <EuField
        label="Discord: Erinnerung zum 2nd UP"
        optional
        hint="Steht im Post zum 2nd UP (Platzhalter {erinnerung})."
      >
        <EuInput
          v-model="reminder2Note"
          as="textarea"
          rows="3"
          maxlength="1000"
          data-testid="mission-reminder2-note"
        />
      </EuField>
    </div>

    <MissionTrainingFields
      v-if="variant === 'edit' && model.type === 'training' && model.training"
      v-model="model.training"
      :lists="lists"
      class="col-span-5 max-lg:col-span-2 max-sm:col-span-1"
    />

    <p
      class="m-0 text-[12px] text-ink-muted"
      :class="variant === 'edit' ? 'col-span-5 max-lg:col-span-2 max-sm:col-span-1' : 'col-span-2 max-md:col-span-1'"
      data-testid="required-legend"
    >
      <span
        class="text-accent-text"
        aria-hidden="true"
      >*</span> Pflichtfeld
    </p>
  </div>
</template>
