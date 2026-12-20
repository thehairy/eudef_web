<script setup lang="ts">
/**
 * Inhalt eines Bausteins bearbeiten (Briefing-Baukasten, WUN-62). Jedes Textfeld trägt seinen Pfad in data-bf
 * („blocks.3.d.text“), damit die Platzhalter-Liste der Missionsseite an der Cursorposition einfügen kann.
 */
import { armLabel, BLOCK_SPECS, type BriefingBlock, type BriefingPhase, type BriefingVehicle, CHECK_QUICK, VEHICLE_POOL, vehicleArmsOf, type VehicleKind, vehicleSeatsLong, vehicleSeatsShort, GOAL_LABEL, type GoalKind, NOTE_LABEL, type NoteLevel, ROE_LABEL, type RoeStatus, RULE_QUICK, SUPPORT_FIELDS, WEATHER } from '@eudef/domain'

export interface Snippet { label: string, text: string, own: boolean }
export interface CatalogVehicleView { id: number, name: string, kind: VehicleKind, crew: number | null, passengers: number | null, arms: string[], dlc: string | null, image: string | null, used?: string[] }

const b = defineModel<BriefingBlock>({ required: true })
const props = defineProps<{
  /** Pfad für data-bf, z. B. „blocks.3.d“ */
  path: string
  teams: { key: string, name: string }[]
  attachments?: { id: number, ref?: number, title: string, url: string, mime?: string, bytes?: number }[]
  /** Textbausteine je Feld (Feindlage, Auftrag, task …) */
  snippets: Record<string, Snippet[]>
  phaseTemplates: { key: string, label: string, phases: BriefingPhase[] }[]
  /** PLANOPS-Link gesetzt: Phasen bekommen das Feld „PLANOPS-Phase“ */
  mapView?: boolean
  draft?: boolean
  /** Fahrzeugkatalog (WUN-59); `addToCatalog` nur mit Recht „Katalog bearbeiten“, liefert die neue ID */
  vehicleCatalog?: CatalogVehicleView[]
  addToCatalog?: ((name: string, kind: VehicleKind) => Promise<number | null>) | null
}>()

const d = computed(() => b.value.d)
const append = (cur: string | undefined, text: string) => (cur ? `${cur}\n${text}` : text)
/** Textbausteine für diesen Baustein: Typ = Feld des alten Briefings */
const FIELD: Partial<Record<BriefingBlock['t'], string>> = { feind: 'feind', zivil: 'zivil', gelaende: 'gelaende', auftrag: 'auftrag', absicht: 'absicht', codes: 'codes' }
const snippetsFor = (k: string | undefined) => (k ? props.snippets[k] ?? [] : [])
const rowSnippets = (label: string) => snippetsFor(/sanit/i.test(label) ? 'sanitaet' : /versorg/i.test(label) ? 'versorgung' : undefined)

function move<T>(list: T[] | undefined, i: number, dir: number) {
  const j = i + dir
  if (!list || j < 0 || j >= list.length) return
  ;[list[i], list[j]] = [list[j]!, list[i]!]
}
function toggleItem(x: string) {
  const items = (d.value.items ??= [])
  const i = items.indexOf(x)
  if (i >= 0) items.splice(i, 1)
  else items.push(x)
}
function addRow(label: string) {
  ;(d.value.rows ??= []).push({ label, text: '' })
}
function phaseTemplate(e: Event) {
  const el = e.target as HTMLSelectElement
  const t = props.phaseTemplates.find(x => x.key === el.value)
  el.value = ''
  if (t) d.value.phases = t.phases.map(p => ({ name: p.name, trigger: p.trigger, text: p.text }))
}
function setMapPhase(p: BriefingPhase, v: string | number | null | undefined) {
  const n = v === '' || v === null || v === undefined ? null : Number(v)
  if (n !== null && Number.isInteger(n) && n >= 0 && n <= 99) p.mapPhase = n
  else delete p.mapPhase
}
function addCol() {
  d.value.cols ??= []
  if (d.value.cols.length >= 8) return
  d.value.cols.push(`Spalte ${d.value.cols.length + 1}`)
  for (const r of d.value.cells ?? []) r.push('')
}
function delCol(i: number) {
  if ((d.value.cols?.length ?? 0) <= 1) return
  d.value.cols!.splice(i, 1)
  for (const r of d.value.cells ?? []) r.splice(i, 1)
}
function toggleAtt(ref: number) {
  const list = (d.value.atts ??= [])
  const i = list.indexOf(ref)
  if (i >= 0) list.splice(i, 1)
  else if (list.length < 6) list.push(ref)
}
/* Fahrzeuge: Suche im Katalog oder Freitext; Arten aus dem Katalog (selbst gepflegt) */
const vk = useVehicleKinds()
const vq = ref('')
const vOpen = ref(false)
const catOf = (id: number | null) => (id ? props.vehicleCatalog?.find(v => v.id === id) : undefined)
const vMatches = computed(() => {
  const q = vq.value.trim().toLowerCase()
  return (props.vehicleCatalog ?? []).filter(v => !q || v.name.toLowerCase().includes(q) || vk.name(v.kind).toLowerCase().includes(q) || v.arms.some(a => a.toLowerCase().includes(q))).slice(0, 8)
})
function addVehicle(vid: number | null, name = '', kind: VehicleKind = vk.kinds.value[0]?.key ?? 'rad') {
  ;(d.value.vehicles ??= []).push({ vid, name: vid ? '' : name.trim(), kind, count: 1, assign: VEHICLE_POOL, note: '' })
  vq.value = ''
  vOpen.value = false
}
async function toCatalog(i: number) {
  const x = d.value.vehicles?.[i]
  if (!x || !props.addToCatalog || !x.name.trim()) return
  const id = await props.addToCatalog(x.name.trim(), x.kind)
  if (id) Object.assign(x, { vid: id, name: '' })
}
/* Bewaffnung je Mission (WUN-71): aufgeklappt je Fahrzeug, Standard aus dem Katalog oder eigene Liste */
const armsOpen = ref(new Set<BriefingVehicle>())
const armsIsOpen = (x: BriefingVehicle) => armsOpen.value.has(toRaw(x))
function toggleArms(x: BriefingVehicle) {
  const r = toRaw(x)
  if (armsOpen.value.has(r)) armsOpen.value.delete(r)
  else armsOpen.value.add(r)
}
const armsOf = (x: BriefingVehicle) => vehicleArmsOf(x, catOf(x.vid)?.arms ?? [])
const armsText = (x: BriefingVehicle) => armsOf(x).list.map(armLabel).join(' · ')
const armsAll = computed(() => [...new Set((props.vehicleCatalog ?? []).flatMap(v => [...v.arms, ...(v.used ?? [])]))].sort((a, z) => a.localeCompare(z, 'de')))
const usedLabels = computed(() => new Set((d.value.rows ?? []).map(r => r.label)))
const isImage = (a: { mime?: string }) => !a.mime || a.mime.startsWith('image/')
const images = computed(() => (props.attachments ?? []).filter(a => a.ref && isImage(a)))
/** Weiterführendes (WUN-60): Dokumente unter den Anlagen (PDF, Office …) */
const docs = computed(() => (props.attachments ?? []).filter(a => a.ref && !isImage(a)))
function toggleDoc(ref: number) {
  const list = (d.value.atts ??= [])
  const i = list.indexOf(ref)
  if (i >= 0) list.splice(i, 1)
  else if (list.length < 12) list.push(ref)
}
const LBL = 'm-0 text-[12px] font-semibold text-ink-soft'
const HELP = 'm-0 text-[12px] text-ink-muted'
const SECTION_LEVELS = [{ v: 1, name: 'Ebene 1', text: '1. Titel' }, { v: 2, name: 'Ebene 2', text: '1.1 Titel, unter dem Abschnitt davor' }] as const
</script>

<template>
  <div class="flex flex-col gap-3">
    <!-- Abschnitt -->
    <template v-if="b.t === 'abschnitt'">
      <EuField label="Überschrift">
        <EuInput
          v-model="d.title"
          size="s"
          maxlength="80"
          placeholder="z. B. Lage"
          :data-bf="`${path}.title`"
        />
      </EuField>
      <div
        role="radiogroup"
        aria-label="Ebene"
        class="flex flex-col gap-1.5"
      >
        <span :class="LBL">Ebene</span>
        <div class="grid grid-cols-2 gap-2 max-sm:grid-cols-1">
          <button
            v-for="x in SECTION_LEVELS"
            :key="x.v"
            type="button"
            role="radio"
            :aria-checked="(d.depth ?? 1) === x.v"
            class="flex cursor-pointer flex-col gap-0.5 rounded-md border border-line-control bg-bg px-3 py-2 text-left text-ink aria-checked:border-accent aria-checked:bg-accent-soft"
            :data-testid="`section-level-${x.v}`"
            @click="d.depth = x.v === 2 ? 2 : undefined"
          >
            <strong class="text-[13px]">{{ x.name }}</strong>
            <span class="text-[12px] text-ink-muted">{{ x.text }}</span>
          </button>
        </div>
      </div>
      <p :class="HELP">
        Die Nummer kommt aus der Reihenfolge, wie in Word: Ebene 1 zählt 1., 2., 3., Ebene 2 zählt darunter 1.1, 1.2.
        Bausteine unter jeder Überschrift bekommen wieder a), b), c).
      </p>
    </template>

    <!-- Textbausteine -->
    <template v-if="['feind', 'eigene', 'zivil', 'gelaende', 'auftrag', 'absicht', 'text'].includes(b.t)">
      <p
        v-if="b.t === 'eigene'"
        :class="HELP"
      >
        Live: eigene Kräfte und Zusagen aus der Slotliste. Hier nur Ergänzungen.
      </p>
      <p
        v-if="b.t === 'gelaende'"
        :class="HELP"
      >
        Live: Karte der Mission.
      </p>
      <EuField
        v-if="b.t !== 'auftrag'"
        label="Bezeichnung"
      >
        <EuInput
          v-model="d.label"
          size="s"
          maxlength="80"
          :data-bf="`${path}.label`"
        />
      </EuField>
      <div
        v-if="b.t === 'gelaende'"
        class="grid grid-cols-3 gap-2 max-sm:grid-cols-1"
      >
        <EuField label="Uhrzeit im Spiel">
          <EuInput
            v-model="d.time"
            size="s"
            maxlength="20"
            placeholder="05:40"
          />
        </EuField>
        <EuField label="Wetter">
          <EuInput
            v-model="d.weather"
            as="select"
            size="s"
          >
            <option value="">
              –
            </option>
            <option
              v-for="w in WEATHER"
              :key="w"
              :value="w"
            >
              {{ w }}
            </option>
          </EuInput>
        </EuField>
        <EuField label="Sicht">
          <EuInput
            v-model="d.sight"
            size="s"
            maxlength="40"
            placeholder="300 m"
          />
        </EuField>
      </div>
      <div class="flex flex-col gap-1.5">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <p :class="LBL">
            Text
          </p>
          <span
            v-if="snippetsFor(FIELD[b.t]).length"
            class="flex flex-wrap gap-1.5"
          >
            <EuButton
              v-for="(x, i) in snippetsFor(FIELD[b.t])"
              :key="i"
              size="s"
              :class="x.own ? 'border-dashed' : ''"
              :title="x.own ? 'Eigener Baustein' : undefined"
              @click="d.text = append(d.text, x.text)"
            >+ {{ x.label }}</EuButton>
          </span>
        </div>
        <EuInput
          v-model="d.text"
          as="textarea"
          rows="3"
          class="min-h-[86px] w-full [field-sizing:content]"
          :data-bf="`${path}.text`"
          :aria-label="`Text ${d.label || b.t}`"
        />
      </div>
      <template v-if="b.t === 'feind'">
        <p :class="LBL">
          Feindkräfte als Tabelle (optional)
        </p>
        <!-- Breite nach dem Editor selbst (Container), nicht nach dem Fenster: im Kompakt-Layout ist die Spalte schmal, das Fenster aber breit (BUG-36) -->
        <div
          v-if="d.enemies?.length"
          class="@container grid gap-2"
          data-testid="enemy-rows"
        >
          <div
            v-for="(e, i) in d.enemies"
            :key="i"
            class="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] gap-2 rounded-md border border-line p-2 @xl:grid-cols-[minmax(0,1.2fr)_minmax(0,0.6fr)_minmax(0,1fr)_minmax(0,1fr)_auto] @xl:border-0 @xl:p-0"
          >
            <EuInput
              v-model="e.unit"
              size="s"
              class="w-full min-w-0"
              placeholder="Einheit"
              aria-label="Einheit"
              :data-bf="`${path}.enemies.${i}.unit`"
            />
            <EuInput
              v-model="e.strength"
              size="s"
              class="w-full min-w-0"
              placeholder="Stärke"
              aria-label="Stärke"
              :data-bf="`${path}.enemies.${i}.strength`"
            />
            <EuInput
              v-model="e.equip"
              size="s"
              class="w-full min-w-0"
              placeholder="Ausrüstung"
              aria-label="Ausrüstung"
              :data-bf="`${path}.enemies.${i}.equip`"
            />
            <EuInput
              v-model="e.where"
              size="s"
              class="w-full min-w-0"
              placeholder="Ort"
              aria-label="Ort"
              :data-bf="`${path}.enemies.${i}.where`"
            />
            <EuButton
              size="icon"
              variant="danger"
              aria-label="Feindkraft entfernen"
              class="col-start-3 row-span-2 row-start-1 self-start @xl:col-start-5 @xl:row-span-1"
              @click="d.enemies!.splice(i, 1)"
            >
              <EuGlyph name="x" />
            </EuButton>
          </div>
        </div>
        <span>
          <EuButton
            size="s"
            variant="ghost"
            :disabled="(d.enemies?.length ?? 0) >= 20"
            @click="(d.enemies ??= []).push({ unit: '', strength: '', equip: '', where: '' })"
          >+ Feindkraft</EuButton>
        </span>
      </template>
    </template>

    <!-- Ziele -->
    <template v-if="b.t === 'ziele'">
      <div
        v-for="(g, i) in d.goals"
        :key="i"
        class="grid grid-cols-[130px_minmax(0,1fr)_auto] gap-2"
      >
        <EuInput
          v-model="g.kind"
          as="select"
          size="s"
          aria-label="Art des Ziels"
        >
          <option
            v-for="(l, k) in GOAL_LABEL"
            :key="k"
            :value="k"
          >
            {{ l }}
          </option>
        </EuInput>
        <EuInput
          v-model="g.text"
          size="s"
          placeholder="z. B. Brücke Nord unbeschädigt nehmen"
          aria-label="Ziel"
          :data-bf="`${path}.goals.${i}.text`"
        />
        <EuButton
          size="icon"
          variant="danger"
          aria-label="Ziel entfernen"
          @click="d.goals!.splice(i, 1)"
        >
          <EuGlyph name="x" />
        </EuButton>
      </div>
      <span>
        <EuButton
          size="s"
          variant="ghost"
          :disabled="(d.goals?.length ?? 0) >= 20"
          @click="(d.goals ??= []).push({ kind: 'neben' as GoalKind, text: '' })"
        >+ Ziel</EuButton>
      </span>
    </template>

    <!-- Phasen -->
    <template v-if="b.t === 'phasen'">
      <div
        v-for="(p, i) in d.phases"
        :key="i"
        class="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] gap-2 rounded-md border border-line p-2"
      >
        <EuInput
          v-model="p.name"
          size="s"
          placeholder="Name"
          aria-label="Phase"
          :data-bf="`${path}.phases.${i}.name`"
        />
        <EuInput
          v-model="p.trigger"
          size="s"
          placeholder="Auslöser"
          aria-label="Auslöser"
          :data-bf="`${path}.phases.${i}.trigger`"
        />
        <span class="flex gap-1">
          <EuButton
            size="icon"
            aria-label="Phase nach oben"
            :disabled="i === 0"
            @click="move(d.phases, i, -1)"
          ><EuGlyph name="chevron-up" /></EuButton>
          <EuButton
            size="icon"
            aria-label="Phase nach unten"
            :disabled="i === d.phases!.length - 1"
            @click="move(d.phases, i, 1)"
          ><EuGlyph name="chevron-down" /></EuButton>
          <EuButton
            size="icon"
            variant="danger"
            aria-label="Phase entfernen"
            @click="d.phases!.splice(i, 1)"
          ><EuGlyph name="x" /></EuButton>
        </span>
        <EuInput
          v-model="p.text"
          as="textarea"
          rows="2"
          class="col-span-3 min-h-[65px] [field-sizing:content]"
          aria-label="Ablauf der Phase"
          placeholder="Was passiert in dieser Phase? Wer macht was?"
          :data-bf="`${path}.phases.${i}.text`"
        />
        <label
          v-if="mapView"
          class="col-span-3 flex items-center gap-2 text-[12px] text-ink-muted"
        >
          PLANOPS-Phase
          <EuInput
            :model-value="p.mapPhase ?? ''"
            type="number"
            min="0"
            max="99"
            size="s"
            class="w-20"
            :aria-label="`PLANOPS-Phase für Phase ${i + 1}`"
            @update:model-value="(x: string | number | null | undefined) => setMapPhase(p, x)"
          />
          <span class="text-ink-dim">leer = Gesamtkarte</span>
        </label>
      </div>
      <div class="flex flex-wrap gap-2">
        <EuButton
          size="s"
          variant="ghost"
          :disabled="(d.phases?.length ?? 0) >= 20"
          @click="(d.phases ??= []).push({ name: '', trigger: '', text: '' })"
        >
          + Phase
        </EuButton>
        <EuInput
          v-if="phaseTemplates.length"
          as="select"
          size="s"
          value=""
          aria-label="Phasen-Vorlage"
          @change="phaseTemplate"
        >
          <option value="">
            Phasen-Vorlage übernehmen …
          </option>
          <option
            v-for="t in phaseTemplates"
            :key="t.key"
            :value="t.key"
          >
            {{ t.label }} ({{ t.phases.length }})
          </option>
        </EuInput>
      </div>
    </template>

    <!-- Aufträge je Team -->
    <template v-if="b.t === 'tasks'">
      <p :class="HELP">
        Teams kommen live aus der Slotliste; neue Teams erscheinen automatisch.
      </p>
      <EuField
        v-for="t in teams"
        :key="t.key"
        :label="t.name"
      >
        <EuInput
          :model-value="d.tasks?.[t.key] ?? ''"
          size="s"
          :placeholder="`Auftrag für ${t.name}`"
          :data-bf="`${path}.tasks.${t.key}`"
          @update:model-value="(x: string | number | null | undefined) => ((d.tasks ??= {})[t.key] = String(x ?? ''))"
        />
      </EuField>
      <p
        v-if="!teams.length"
        :class="HELP"
      >
        Noch keine Teams in der Slotliste.
      </p>
    </template>

    <!-- Einsatzunterstützung (WUN-61) / Eigene Felder -->
    <template v-if="b.t === 'unterstuetzung' || b.t === 'felder'">
      <div
        v-for="(r, i) in d.rows"
        :key="i"
        class="flex flex-col gap-1.5 border-l-2 border-line-strong pl-3"
      >
        <div class="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
          <EuInput
            v-model="r.label"
            size="s"
            maxlength="80"
            placeholder="Bezeichnung, z. B. Artillerie"
            aria-label="Bezeichnung"
          />
          <span class="flex gap-1">
            <EuButton
              size="icon"
              aria-label="Feld nach oben"
              :disabled="i === 0"
              @click="move(d.rows, i, -1)"
            ><EuGlyph name="chevron-up" /></EuButton>
            <EuButton
              size="icon"
              aria-label="Feld nach unten"
              :disabled="i === d.rows!.length - 1"
              @click="move(d.rows, i, 1)"
            ><EuGlyph name="chevron-down" /></EuButton>
            <EuButton
              size="icon"
              variant="danger"
              aria-label="Feld entfernen"
              @click="d.rows!.splice(i, 1)"
            ><EuGlyph name="x" /></EuButton>
          </span>
        </div>
        <span
          v-if="rowSnippets(r.label).length"
          class="flex flex-wrap gap-1.5"
        >
          <EuButton
            v-for="(x, k) in rowSnippets(r.label)"
            :key="k"
            size="s"
            :class="x.own ? 'border-dashed' : ''"
            @click="r.text = append(r.text, x.text)"
          >+ {{ x.label }}</EuButton>
        </span>
        <EuInput
          v-model="r.text"
          as="textarea"
          rows="2"
          class="min-h-[65px] w-full [field-sizing:content]"
          :aria-label="`Text ${r.label || 'Feld'}`"
          :placeholder="/sanit/i.test(r.label) ? 'CCP / Evakuierung' : /versorg/i.test(r.label) ? 'Munition, Nachschub, Resupply-Verfahren' : 'Mittel, Anforderung über, Rufzeichen, Verfügbarkeit'"
          :data-bf="`${path}.rows.${i}.text`"
        />
      </div>
      <template v-if="b.t === 'unterstuetzung'">
        <p :class="LBL">
          Feld hinzufügen
        </p>
        <div
          class="flex flex-wrap gap-1.5"
          data-testid="support-quick"
        >
          <EuButton
            v-for="x in SUPPORT_FIELDS.filter(x => !usedLabels.has(x))"
            :key="x"
            size="s"
            :disabled="(d.rows?.length ?? 0) >= 20"
            @click="addRow(x)"
          >
            + {{ x }}
          </EuButton>
          <EuButton
            size="s"
            variant="accent"
            :disabled="(d.rows?.length ?? 0) >= 20"
            @click="addRow('')"
          >
            + Eigenes Feld
          </EuButton>
        </div>
      </template>
      <span v-else>
        <EuButton
          size="s"
          variant="ghost"
          :disabled="(d.rows?.length ?? 0) >= 20"
          @click="addRow('')"
        >+ Feld</EuButton>
      </span>
    </template>

    <!-- Fahrzeuge & Fuhrpark (WUN-59) -->
    <template v-if="b.t === 'fahrzeuge'">
      <div
        v-for="(x, i) in d.vehicles"
        :key="i"
        class="grid grid-cols-[64px_minmax(0,1fr)_70px_150px_auto] items-center gap-2 rounded-md border border-line bg-bg p-2 max-md:grid-cols-[48px_minmax(0,1fr)_auto]"
        data-testid="briefing-vehicle"
      >
        <span class="flex h-10 items-center justify-center overflow-hidden rounded-sm">
          <img
            v-if="catOf(x.vid)?.image"
            :src="catOf(x.vid)!.image!"
            :alt="catOf(x.vid)!.name"
            class="h-full w-full object-cover"
          >
          <BriefingVehicleMotif
            v-else
            :kind="catOf(x.vid)?.kind ?? x.kind"
          />
        </span>
        <span
          v-if="x.vid"
          class="flex min-w-0 flex-col"
        >
          <strong class="truncate text-[13px]">{{ catOf(x.vid)?.name ?? 'Nicht mehr im Katalog' }}</strong>
          <span
            v-if="catOf(x.vid)"
            class="truncate text-[11px] text-ink-muted"
            :title="vehicleSeatsLong(catOf(x.vid)!)"
          >{{ vk.name(catOf(x.vid)!.kind) }}{{ vehicleSeatsShort(catOf(x.vid)!) ? ` · ${vehicleSeatsShort(catOf(x.vid)!)}` : '' }}{{ catOf(x.vid)!.dlc ? ` · DLC ${catOf(x.vid)!.dlc}` : '' }}</span>
          <span
            v-if="armsText(x) || armsOf(x).custom"
            class="flex min-w-0 items-center gap-1.5 text-[11px] text-ink-soft"
            data-testid="vehicle-arms-line"
          >
            <span
              class="truncate"
              :title="armsText(x)"
            >{{ armsText(x) || 'keine Bewaffnung' }}</span>
          </span>
        </span>
        <span
          v-else
          class="flex min-w-0 flex-wrap items-center gap-1.5"
        >
          <EuInput
            v-model="x.name"
            size="s"
            maxlength="128"
            placeholder="Name"
            aria-label="Name des Fahrzeugs"
            class="min-w-32 flex-1"
          />
          <EuChip
            size="s"
            variant="dim"
          >Freitext</EuChip>
          <EuInput
            v-model="x.kind"
            as="select"
            size="s"
            aria-label="Art"
          >
            <option
              v-for="k in vk.kinds.value"
              :key="k.key"
              :value="k.key"
            >
              {{ k.name }}
            </option>
            <option
              v-if="!vk.kinds.value.some(k => k.key === x.kind)"
              :value="x.kind"
            >
              {{ vk.name(x.kind) }}
            </option>
          </EuInput>
          <EuButton
            v-if="addToCatalog"
            size="s"
            variant="ghost"
            :disabled="!x.name.trim()"
            data-testid="vehicle-to-catalog"
            @click="toCatalog(i)"
          >In den Katalog</EuButton>
        </span>
        <EuInput
          v-model.number="x.count"
          type="number"
          min="1"
          max="99"
          size="s"
          aria-label="Anzahl"
        />
        <EuInput
          v-model="x.assign"
          as="select"
          size="s"
          aria-label="Zuordnung"
          class="max-md:col-span-2"
        >
          <option :value="VEHICLE_POOL">
            Frei wählbar
          </option>
          <option
            v-for="t in teams"
            :key="t.key"
            :value="t.key"
          >
            {{ t.name }}
          </option>
        </EuInput>
        <EuButton
          size="icon"
          variant="danger"
          aria-label="Fahrzeug entfernen"
          @click="d.vehicles!.splice(i, 1)"
        >
          <EuGlyph name="x" />
        </EuButton>
        <EuInput
          v-model="x.note"
          size="s"
          maxlength="200"
          placeholder="Hinweis (optional), z. B. nur nach Freigabe"
          aria-label="Hinweis"
          class="col-span-full"
          :data-bf="`${path}.vehicles.${i}.note`"
        />
        <span class="col-span-full flex flex-wrap items-center gap-2">
          <EuButton
            size="s"
            :variant="armsIsOpen(x) ? 'accent' : 'secondary'"
            :aria-expanded="armsIsOpen(x)"
            data-testid="vehicle-arms-toggle"
            @click="toggleArms(x)"
          >
            <EuGlyph :name="armsIsOpen(x) ? 'chevron-down' : 'chevron-right'" />
            Bewaffnung {{ armsOf(x).custom ? 'bearbeiten' : 'anpassen' }}
          </EuButton>
          <EuChip
            v-if="armsOf(x).custom"
            size="s"
            variant="pending"
            data-testid="vehicle-arms-custom"
          >Für diese Mission</EuChip>
          <EuChip
            v-else
            size="s"
            variant="dim"
          >{{ x.vid ? 'Standard' : 'Keine Bewaffnung' }}</EuChip>
        </span>
        <BriefingVehicleArmsEdit
          v-if="armsIsOpen(x)"
          :model-value="x"
          :catalog="catOf(x.vid)?.arms ?? []"
          :used="catOf(x.vid)?.used"
          :all="armsAll"
        />
      </div>
      <div class="relative">
        <EuInput
          v-model="vq"
          size="s"
          class="w-full"
          placeholder="Fahrzeug suchen oder Freitext eingeben …"
          aria-label="Fahrzeug suchen"
          autocomplete="off"
          data-testid="vehicle-search"
          :disabled="(d.vehicles?.length ?? 0) >= 30"
          @focus="vOpen = true"
          @input="vOpen = true"
          @keydown.enter.prevent="vMatches[0] && vq.trim() ? addVehicle(vMatches[0].id) : vq.trim() && addVehicle(null, vq)"
          @keydown.escape="vOpen = false"
        />
        <div
          v-if="vOpen"
          class="absolute inset-x-0 top-full z-20 mt-1 flex flex-col rounded-md border border-line-strong bg-surface-300 p-1 shadow-lg"
        >
          <button
            v-for="v in vMatches"
            :key="v.id"
            type="button"
            class="flex cursor-pointer items-center gap-2 rounded-sm border-0 bg-transparent px-2 py-1.5 text-left text-[13px] text-ink hover:bg-surface-200"
            @mousedown.prevent
            @click="addVehicle(v.id)"
          >
            <span class="h-5 w-9 shrink-0"><BriefingVehicleMotif :kind="v.kind" /></span>
            <strong>{{ v.name }}</strong>
            <span class="min-w-0 truncate text-[11px] text-ink-muted">{{ vk.name(v.kind) }}{{ vehicleSeatsShort(v) ? ` · ${vehicleSeatsShort(v)}` : '' }}{{ v.arms.length ? ` · ${v.arms.join(', ')}` : '' }}{{ v.dlc ? ` · ${v.dlc}` : '' }}</span>
          </button>
          <button
            v-if="vq.trim()"
            type="button"
            class="cursor-pointer rounded-sm border-0 bg-transparent px-2 py-1.5 text-left text-[13px] text-accent-text hover:bg-surface-200"
            data-testid="vehicle-free"
            @mousedown.prevent
            @click="addVehicle(null, vq)"
          >
            + „{{ vq.trim() }}“ als Freitext
          </button>
          <p
            v-if="!vMatches.length && !vq.trim()"
            class="m-0 px-2 py-1.5 text-[12px] text-ink-dim"
          >
            Katalog leer. Name eintippen für Freitext.
          </p>
          <EuButton
            size="s"
            variant="ghost"
            class="self-end"
            @mousedown.prevent
            @click="vOpen = false"
          >
            Schließen
          </EuButton>
        </div>
      </div>
      <p :class="HELP">
        Den Katalog pflegen Admins unter Missionen › Karten &amp; Loadouts. Was fehlt, geht als Freitext.
      </p>
      <EuField label="Text über der Liste (optional)">
        <EuInput
          v-model="d.text"
          as="textarea"
          rows="2"
          class="min-h-[65px] w-full [field-sizing:content]"
          placeholder="z. B. Wo die Fahrzeuge stehen, wer fahren darf"
          :data-bf="`${path}.text`"
        />
      </EuField>
    </template>

    <!-- Funk / Loadout: live + Ergänzung -->
    <template v-if="b.t === 'funk' || b.t === 'loadout'">
      <p :class="HELP">
        {{ b.t === 'funk' ? 'Live: Netze, Geräte und Kanäle aus dem Funkplan der Slotliste (dort bearbeiten).' : 'Live: Loadout und DLC der Mission.' }}
      </p>
      <EuField :label="b.t === 'funk' ? 'Ergänzung (optional)' : 'Besonderheiten (optional)'">
        <EuInput
          v-model="d.text"
          as="textarea"
          rows="2"
          class="min-h-[65px] w-full [field-sizing:content]"
          :data-bf="`${path}.text`"
        />
      </EuField>
    </template>

    <!-- Codewörter -->
    <template v-if="b.t === 'codes'">
      <div
        v-for="(c, i) in d.codes"
        :key="i"
        class="grid grid-cols-[160px_minmax(0,1fr)_auto] gap-2 max-sm:grid-cols-[1fr_auto]"
      >
        <EuInput
          v-model="c.code"
          size="s"
          placeholder="Codewort"
          aria-label="Codewort"
          class="font-mono"
        />
        <EuInput
          v-model="c.meaning"
          size="s"
          placeholder="Bedeutung"
          aria-label="Bedeutung"
          :data-bf="`${path}.codes.${i}.meaning`"
        />
        <EuButton
          size="icon"
          variant="danger"
          aria-label="Codewort entfernen"
          @click="d.codes!.splice(i, 1)"
        >
          <EuGlyph name="x" />
        </EuButton>
      </div>
      <span>
        <EuButton
          size="s"
          variant="ghost"
          :disabled="(d.codes?.length ?? 0) >= 30"
          @click="(d.codes ??= []).push({ code: '', meaning: '' })"
        >+ Codewort</EuButton>
      </span>
      <div class="flex flex-wrap items-center justify-between gap-2">
        <p :class="LBL">
          Erkennung, Meldewesen
        </p>
        <span
          v-if="snippetsFor('codes').length"
          class="flex flex-wrap gap-1.5"
        >
          <EuButton
            v-for="(x, i) in snippetsFor('codes')"
            :key="i"
            size="s"
            :class="x.own ? 'border-dashed' : ''"
            @click="d.text = append(d.text, x.text)"
          >+ {{ x.label }}</EuButton>
        </span>
      </div>
      <EuInput
        v-model="d.text"
        as="textarea"
        rows="2"
        class="min-h-[65px] w-full [field-sizing:content]"
        placeholder="Erkennungszeichen, Meldewesen"
        aria-label="Erkennung, Meldewesen"
        :data-bf="`${path}.text`"
      />
    </template>

    <p
      v-if="b.t === 'kette'"
      :class="HELP"
    >
      Live aus der Besetzung: Hauptzeus, Zugführer, Führer je Gruppe. Nichts einzutragen.
    </p>
    <p
      v-if="b.t === 'karte'"
      :class="HELP"
    >
      Die Lagekarte aus PLANOPS erscheint an dieser Stelle statt in der Seitenspalte.
    </p>

    <!-- ROE -->
    <template v-if="b.t === 'roe'">
      <div
        class="grid grid-cols-3 gap-2 max-sm:grid-cols-1"
        role="radiogroup"
        aria-label="Waffenstatus"
      >
        <button
          v-for="(x, k) in ROE_LABEL"
          :key="k"
          type="button"
          role="radio"
          :aria-checked="d.status === k"
          class="flex cursor-pointer flex-col gap-0.5 rounded-md border border-line-control bg-bg px-3 py-2 text-left text-ink aria-checked:border-accent aria-checked:bg-accent-soft"
          @click="d.status = k as RoeStatus"
        >
          <strong class="text-[13px]">{{ x.name }}</strong>
          <span class="text-[12px] text-ink-muted">{{ x.text }}</span>
        </button>
      </div>
      <EuField label="Weitere Regeln">
        <EuInput
          v-model="d.text"
          as="textarea"
          rows="2"
          class="min-h-[65px] w-full [field-sizing:content]"
          placeholder="z. B. Kein Beschuss von Gebäuden mit Zivilisten"
          :data-bf="`${path}.text`"
        />
      </EuField>
    </template>

    <!-- Zeitplan -->
    <template v-if="b.t === 'ablauf'">
      <p :class="HELP">
        Live aus „Ablauf des Abends“ der Mission (Eckdaten). Hier eigene Zeilen ergänzen.
      </p>
      <div
        v-for="(x, i) in d.steps"
        :key="i"
        class="grid grid-cols-[90px_minmax(0,1fr)_auto] gap-2"
      >
        <EuInput
          v-model="x.time"
          size="s"
          maxlength="12"
          placeholder="20:45"
          aria-label="Uhrzeit"
        />
        <EuInput
          v-model="x.text"
          size="s"
          placeholder="z. B. Pause / Nachladen"
          aria-label="Was passiert"
          :data-bf="`${path}.steps.${i}.text`"
        />
        <EuButton
          size="icon"
          variant="danger"
          aria-label="Zeile entfernen"
          @click="d.steps!.splice(i, 1)"
        >
          <EuGlyph name="x" />
        </EuButton>
      </div>
      <span>
        <EuButton
          size="s"
          variant="ghost"
          :disabled="(d.steps?.length ?? 0) >= 12"
          @click="(d.steps ??= []).push({ time: '', text: '' })"
        >+ Zeile</EuButton>
      </span>
    </template>

    <!-- Regeln / Checkliste -->
    <template v-if="b.t === 'regeln' || b.t === 'checkliste'">
      <div class="flex flex-wrap gap-1.5">
        <EuButton
          v-for="x in b.t === 'regeln' ? RULE_QUICK : CHECK_QUICK"
          :key="x"
          size="s"
          :aria-pressed="d.items?.includes(x) ?? false"
          @click="toggleItem(x)"
        >
          {{ x }}
        </EuButton>
      </div>
      <div
        v-for="(_, i) in d.items"
        :key="i"
        class="grid grid-cols-[minmax(0,1fr)_auto] gap-2"
      >
        <EuInput
          v-model="d.items![i]"
          size="s"
          placeholder="Eigener Punkt"
          aria-label="Punkt"
          :data-bf="`${path}.items.${i}`"
        />
        <EuButton
          size="icon"
          variant="danger"
          aria-label="Punkt entfernen"
          @click="d.items!.splice(i, 1)"
        >
          <EuGlyph name="x" />
        </EuButton>
      </div>
      <span>
        <EuButton
          size="s"
          variant="ghost"
          :disabled="(d.items?.length ?? 0) >= 30"
          @click="(d.items ??= []).push('')"
        >+ Eigener Punkt</EuButton>
      </span>
    </template>

    <!-- Bild / Bildergruppe -->
    <template v-if="b.t === 'bild' || b.t === 'galerie'">
      <EuField
        v-if="b.t === 'galerie'"
        label="Überschrift"
      >
        <EuInput
          v-model="d.title"
          size="s"
          maxlength="80"
        />
      </EuField>
      <p :class="HELP">
        {{ images.length ? (b.t === 'bild' ? 'Anlage wählen:' : 'Bis zu 6 Anlagen wählen:') : 'Erst unter „Anlagen“ ein Bild hochladen, dann hier wählen.' }}
      </p>
      <div
        v-if="images.length"
        class="grid grid-cols-[repeat(auto-fill,minmax(120px,1fr))] gap-2"
      >
        <button
          v-for="a in images"
          :key="a.id"
          type="button"
          :aria-pressed="b.t === 'bild' ? d.att === a.ref : d.atts?.includes(a.ref!) ?? false"
          class="flex cursor-pointer flex-col gap-1 rounded-md border-2 border-line bg-bg p-1 text-left text-[11px] text-ink-muted aria-pressed:border-accent"
          @click="b.t === 'bild' ? (d.att = d.att === a.ref ? null : a.ref!) : toggleAtt(a.ref!)"
        >
          <img
            :src="a.url"
            :alt="a.title"
            loading="lazy"
            class="block aspect-[4/3] w-full rounded-sm object-cover"
          >
          <span class="truncate">{{ a.title }}</span>
        </button>
      </div>
      <template v-if="b.t === 'bild'">
        <EuField label="Bildunterschrift (optional)">
          <EuInput
            v-model="d.caption"
            size="s"
            maxlength="200"
            :data-bf="`${path}.caption`"
          />
        </EuField>
        <EuField label="Text daneben (optional)">
          <EuInput
            v-model="d.text"
            as="textarea"
            rows="2"
            class="min-h-[65px] w-full [field-sizing:content]"
            :data-bf="`${path}.text`"
          />
        </EuField>
      </template>
    </template>

    <!-- Weiterführendes (WUN-60): Links + Dokumente aus den Anlagen -->
    <template v-if="b.t === 'lesen'">
      <EuField label="Überschrift">
        <EuInput
          v-model="d.title"
          size="s"
          maxlength="80"
        />
      </EuField>
      <MissionBriefingReading
        v-model="d.links"
        editing
        bare
      />
      <p :class="LBL">
        Dokumente
      </p>
      <p :class="HELP">
        {{ docs.length ? 'Bis zu 12 Dokumente aus den Anlagen wählen:' : 'Erst unter „Anlagen“ ein Dokument (PDF, Word, Excel …) hochladen, dann hier wählen.' }}
      </p>
      <div
        v-if="docs.length"
        class="flex flex-wrap gap-1.5"
      >
        <EuButton
          v-for="a in docs"
          :key="a.id"
          size="s"
          :variant="d.atts?.includes(a.ref!) ? 'primary' : 'secondary'"
          :aria-pressed="d.atts?.includes(a.ref!) ?? false"
          data-testid="reading-doc"
          @click="toggleDoc(a.ref!)"
        >
          <EuGlyph name="paperclip" /> {{ a.title }}
        </EuButton>
      </div>
      <EuField label="Text dazu (optional)">
        <EuInput
          v-model="d.text"
          as="textarea"
          rows="2"
          class="min-h-[65px] w-full [field-sizing:content]"
          :placeholder="BLOCK_SPECS.lesen.hint"
          :data-bf="`${path}.text`"
        />
      </EuField>
    </template>

    <!-- Hinweis -->
    <template v-if="b.t === 'hinweis'">
      <div
        class="flex flex-wrap gap-1.5"
        role="radiogroup"
        aria-label="Stufe"
      >
        <EuButton
          v-for="(l, k) in NOTE_LABEL"
          :key="k"
          size="s"
          role="radio"
          :aria-checked="d.level === k"
          :aria-pressed="d.level === k"
          @click="d.level = k as NoteLevel"
        >
          {{ l }}
        </EuButton>
      </div>
      <EuField label="Überschrift (optional)">
        <EuInput
          v-model="d.title"
          size="s"
          maxlength="120"
          :data-bf="`${path}.title`"
        />
      </EuField>
      <EuField label="Text">
        <EuInput
          v-model="d.text"
          as="textarea"
          rows="2"
          class="min-h-[65px] w-full [field-sizing:content]"
          :data-bf="`${path}.text`"
        />
      </EuField>
    </template>

    <!-- Funkspruch -->
    <template v-if="b.t === 'funkspruch'">
      <EuField label="Absender">
        <EuInput
          v-model="d.from"
          size="s"
          maxlength="80"
          placeholder="HQ AN ALLE"
        />
      </EuField>
      <EuField label="Funkspruch">
        <EuInput
          v-model="d.text"
          as="textarea"
          rows="3"
          class="min-h-[86px] w-full font-mono [field-sizing:content]"
          placeholder="Story-Einstieg, z. B. letzte Meldung eines Außenpostens"
          :data-bf="`${path}.text`"
        />
      </EuField>
    </template>

    <!-- Tabelle -->
    <template v-if="b.t === 'tabelle'">
      <EuField label="Überschrift (optional)">
        <EuInput
          v-model="d.title"
          size="s"
          maxlength="120"
          :data-bf="`${path}.title`"
        />
      </EuField>
      <div class="overflow-x-auto">
        <table class="w-full border-collapse">
          <thead>
            <tr>
              <th
                v-for="(_, i) in d.cols"
                :key="i"
                class="p-1"
              >
                <span class="flex gap-1">
                  <EuInput
                    v-model="d.cols![i]"
                    size="s"
                    maxlength="60"
                    class="min-w-24 flex-1 font-semibold"
                    :aria-label="`Spalte ${i + 1}`"
                  />
                  <EuButton
                    size="icon"
                    variant="danger"
                    :disabled="d.cols!.length <= 1"
                    :aria-label="`Spalte ${i + 1} entfernen`"
                    @click="delCol(i)"
                  ><EuGlyph name="x" /></EuButton>
                </span>
              </th>
              <th class="w-10" />
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="(row, ri) in d.cells"
              :key="ri"
            >
              <td
                v-for="(_, ci) in row"
                :key="ci"
                class="p-1"
              >
                <EuInput
                  v-model="row[ci]"
                  size="s"
                  class="w-full min-w-24"
                  :aria-label="`Zeile ${ri + 1}, Spalte ${ci + 1}`"
                  :data-bf="`${path}.cells.${ri}.${ci}`"
                />
              </td>
              <td class="p-1">
                <EuButton
                  size="icon"
                  variant="danger"
                  :aria-label="`Zeile ${ri + 1} entfernen`"
                  @click="d.cells!.splice(ri, 1)"
                >
                  <EuGlyph name="x" />
                </EuButton>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <span class="flex gap-2">
        <EuButton
          size="s"
          variant="ghost"
          :disabled="(d.cells?.length ?? 0) >= 30"
          @click="(d.cells ??= []).push((d.cols ?? []).map(() => ''))"
        >+ Zeile</EuButton>
        <EuButton
          size="s"
          variant="ghost"
          :disabled="(d.cols?.length ?? 0) >= 8"
          @click="addCol"
        >+ Spalte</EuButton>
      </span>
    </template>

    <p
      v-if="b.t === 'trenner'"
      :class="HELP"
    >
      Eine Linie als optische Pause. Nichts einzutragen.
    </p>
  </div>
</template>
