<script setup lang="ts">
/**
 * Ansicht eines Briefings aus Bausteinen (WUN-62): Abschnitte mit Nummer, Bausteine darunter mit a), b) …
 * Leere Bausteine und leere Abschnitte erscheinen nicht (in der Vorschau als Hinweis). Live-Bausteine holen ihre
 * Daten aus der Mission (Platzhalter, Teams, Ablauf, Anlagen); Funkplan und Lagekarte liefert die Missionsseite
 * über die Slots `funk` und `karte`.
 */
import { briefingFileType, type BriefingBlock, blockSections, blockVisLabel, BLOCK_SPECS, isBlockVisDefault, GOAL_LABEL, isBlockEmpty, NOTE_LABEL, resolvePlaceholders, ROE_LABEL, type BriefingVehicle, VEHICLE_POOL, type VehicleArm, type VehicleKind, vehicleArmsOf } from '@eudef/domain'
import type { CatalogVehicleView } from './BlockEdit.vue'

const props = defineProps<{
  blocks: BriefingBlock[]
  vars: { title: string, items: { name: string, value: string }[] }[]
  teams: { key: string, name: string }[]
  missionId?: number
  /** Ablauf der Mission mit Uhrzeit (Baustein „Zeitplan des Abends“) */
  schedule?: { time: string, title: string, text: string }[]
  attachments?: { id: number, ref?: number, title: string, url: string, mime?: string, bytes?: number }[]
  /** Vorschau im Editor: leere Bausteine als Hinweis statt ausgeblendet */
  preview?: boolean
  /** Im Assistenten: Live-Daten gibt es erst nach dem Veröffentlichen */
  draft?: boolean
  /** Katalog-Fahrzeuge (WUN-59) */
  vehicles?: CatalogVehicleView[]
  /** Leitung: Bausteine mit eingeschränkter Sichtbarkeit markieren (WUN-62) */
  markVis?: boolean
}>()

const values = computed(() => new Map(props.vars.flatMap(g => g.items).filter(i => i.value).map(i => [i.name.toLowerCase(), i.value])))
const r = (t: string | undefined) => resolvePlaceholders(t ?? '', values.value)
const v = (name: string) => values.value.get(name.toLowerCase()) ?? ''

const shown = computed(() => props.blocks.filter(b => b.on && (props.preview || !isBlockEmpty(b))))
const vk = useVehicleKinds()
const sections = computed(() => blockSections(shown.value, props.preview))
const empty = (b: BriefingBlock) => isBlockEmpty(b)
const hint = (b: BriefingBlock) => `[${BLOCK_SPECS[b.t].hint ?? BLOCK_SPECS[b.t].name}]`

/** Kommandokette aus den Führungs-Platzhaltern (wie in der Seitenspalte) */
const chain = computed(() => {
  const lead = props.vars.find(g => g.title === 'Führung')?.items ?? []
  return lead.filter(i => i.name === 'Hauptzeus' || i.name === 'Zugführer' || i.name.startsWith('Führer '))
    .map(i => ({ label: i.name.startsWith('Führer ') ? `${i.name.slice(7)} – Führer` : i.name, value: i.value }))
})
const att = (ref: number | null | undefined) => (ref ? props.attachments?.find(a => a.ref === ref) : undefined)
const scheduleRows = (b: BriefingBlock) => [
  ...(props.schedule ?? []).map(x => ({ time: x.time, text: x.text ? `${x.title} – ${x.text}` : x.title, own: false })),
  ...(b.d.steps ?? []).filter(x => x.time.trim() || x.text.trim()).map(x => ({ time: x.time, text: x.text, own: true })),
].sort((a, z) => a.time.localeCompare(z.time))

/* Fahrzeuge: Katalogdaten einsetzen, gelöschte Katalog-Fahrzeuge fallen weg */
interface VehicleRow { name: string, kind: VehicleKind, crew: number | null, passengers: number | null, arms: VehicleArm[], custom: boolean, dlc: string | null, image: string | null, count: number, assign: string, note: string, free: boolean }
/* Bewaffnung je Mission (WUN-71): eigene Liste ersetzt den Katalog-Standard, eingefrorener Stand nach Missionsende */
function armsRow(x: BriefingVehicle, catalog: readonly string[]) {
  const a = vehicleArmsOf(x, catalog)
  return { arms: a.list, custom: a.custom }
}
function vehicleRows(b: BriefingBlock): VehicleRow[] {
  return (b.d.vehicles ?? []).flatMap((x): VehicleRow[] => {
    if (x.vid) {
      const v = props.vehicles?.find(y => y.id === x.vid)
      return v ? [{ name: v.name, kind: v.kind, crew: v.crew, passengers: v.passengers, ...armsRow(x, v.arms), dlc: v.dlc, image: v.image, count: x.count, assign: x.assign, note: x.note, free: false }] : []
    }
    return [{ name: x.name, kind: x.kind, crew: null, passengers: null, ...armsRow(x, []), dlc: null, image: null, count: x.count, assign: x.assign, note: x.note, free: true }]
  })
}
const visText = (b: BriefingBlock) => (props.markVis && !isBlockVisDefault(b) ? blockVisLabel(b, k => props.teams.find(t => t.key === k)?.name ?? k) : '')
const teamName = (k: string) => (k === VEHICLE_POOL ? 'Frei wählbar' : props.teams.find(t => t.key === k)?.name ?? k)
/** Summe unter dem Fuhrpark: Fahrzeuge (mit Anzahl), Besatzung und Passagiere; Freitext-Fahrzeuge ohne Sitze */
function vehicleSum(b: BriefingBlock) {
  const rows = vehicleRows(b)
  return {
    count: rows.reduce((n, x) => n + x.count, 0),
    crew: rows.reduce((n, x) => n + (x.crew ?? 0) * x.count, 0),
    passengers: rows.reduce((n, x) => n + (x.passengers ?? 0) * x.count, 0),
    free: rows.some(x => x.free),
  }
}
const vehicleGroups = (b: BriefingBlock) => {
  const rows = vehicleRows(b)
  return [...new Set(rows.map(r => r.assign))].map(k => ({ key: k, name: teamName(k), rows: rows.filter(r => r.assign === k) }))
}

/* Checkliste: Haken merkt sich nur der Browser */
const checks = ref<Record<string, boolean>>({})
const checkKey = (b: BriefingBlock, i: number) => `${b.id}:${i}`
const storeKey = computed(() => `eu-brief-check:${props.missionId ?? 'neu'}`)
onMounted(() => {
  try {
    checks.value = JSON.parse(localStorage.getItem(storeKey.value) ?? '{}') as Record<string, boolean>
  }
  catch {
    checks.value = {}
  }
})
function toggleCheck(k: string, on: boolean) {
  checks.value = { ...checks.value, [k]: on }
  try {
    localStorage.setItem(storeKey.value, JSON.stringify(checks.value))
  }
  catch {
    // privater Modus: Haken gelten nur bis zum Neuladen
  }
}
const ROW = 'grid grid-cols-[150px_minmax(0,1fr)] gap-x-4 text-[14px] max-sm:grid-cols-1'
const NOTE_CLS = { info: 'border-accent bg-accent-soft', wichtig: 'border-warn bg-warn-soft', gefahr: 'border-danger-text bg-danger-soft' } as const
const ROE_CLS = { frei: 'border-danger-text text-danger-text', eng: 'border-warn text-warn-text', halt: 'border-accent text-accent-text' } as const
</script>

<template>
  <div
    class="flex flex-col"
    data-testid="briefing-blocks-view"
  >
    <p
      v-if="!sections.length"
      class="m-0 py-4 text-[14px] text-ink-dim"
    >
      Noch keine Bausteine.
    </p>
    <section
      v-for="(sec, si) in sections"
      :key="sec.head?.id ?? `s${si}`"
      class="flex flex-col gap-3 border-b border-line py-4 first:pt-0 last:border-b-0 last:pb-0"
    >
      <h3
        v-if="sec.head"
        class="m-0 font-display font-bold uppercase"
        :class="sec.lvl === 2 ? 'text-[16px]' : 'text-[20px]'"
        :data-level="sec.lvl"
      >
        <span class="text-accent-text">{{ sec.num }}</span> {{ sec.head.d.title }}
        <EuChip
          v-if="visText(sec.head)"
          size="s"
          variant="pending"
          class="ml-2 align-middle"
          data-testid="block-vis-mark"
        >
          Sichtbar: {{ visText(sec.head) }}
        </EuChip>
      </h3>
      <div
        v-for="{ b, letter } in sec.items"
        :key="b.id"
        :data-block="b.t"
        :data-bid="b.id"
        class="min-w-0"
        :class="visText(b) ? 'rounded-md border border-dashed border-line-strong p-2' : ''"
      >
        <EuChip
          v-if="visText(b)"
          size="s"
          variant="pending"
          class="mb-2"
          data-testid="block-vis-mark"
        >
          Sichtbar: {{ visText(b) }}
        </EuChip>
        <!-- Textbausteine als Zeile: Bezeichnung links, Text rechts -->
        <div
          v-if="b.lay === 'zeile' && ['feind', 'eigene', 'zivil', 'gelaende', 'auftrag', 'absicht', 'text'].includes(b.t)"
          :class="ROW"
        >
          <span class="text-ink-muted">{{ letter }} {{ b.d.label || BLOCK_SPECS[b.t].name }}</span>
          <div class="min-w-0">
            <p
              v-if="b.t === 'eigene'"
              class="m-0"
            >
              {{ draft ? 'Aus der Slotliste, sobald veröffentlicht' : v('Eigene Kräfte') || '–' }}<template v-if="v('Zusagen')">
                · {{ v('Zusagen') }}
              </template>
            </p>
            <p
              v-if="b.t === 'gelaende'"
              class="m-0"
            >
              {{ [v('Karte'), b.d.time && `${b.d.time} Uhr`, b.d.weather, b.d.sight && `Sicht ${b.d.sight}`].filter(Boolean).join(' · ') }}
            </p>
            <p
              v-if="b.d.text || !['eigene', 'gelaende'].includes(b.t)"
              class="m-0 whitespace-pre-line"
              :class="b.d.text ? '' : 'text-ink-dim'"
            >
              {{ b.d.text ? r(b.d.text) : hint(b) }}
            </p>
          </div>
        </div>
        <!-- Textbausteine als Absatz oder hervorgehoben -->
        <div
          v-else-if="['feind', 'eigene', 'zivil', 'gelaende', 'auftrag', 'absicht', 'text'].includes(b.t)"
          class="flex flex-col gap-1.5"
        >
          <p
            v-if="b.t !== 'auftrag' || b.lay !== 'hervor' || letter"
            class="m-0 text-[14px] font-semibold text-ink-soft"
          >
            {{ letter }} {{ b.d.label || BLOCK_SPECS[b.t].name }}
          </p>
          <p
            v-if="b.t === 'eigene'"
            class="m-0 text-[14px]"
          >
            {{ draft ? 'Aus der Slotliste, sobald veröffentlicht' : v('Eigene Kräfte') || '–' }}
          </p>
          <p
            v-if="b.t === 'gelaende'"
            class="m-0 text-[14px]"
          >
            {{ [v('Karte'), b.d.time && `${b.d.time} Uhr`, b.d.weather, b.d.sight && `Sicht ${b.d.sight}`].filter(Boolean).join(' · ') }}
          </p>
          <p
            v-if="b.d.text || !['eigene', 'gelaende'].includes(b.t)"
            class="m-0 whitespace-pre-line"
            :class="[
              b.lay === 'hervor' ? 'border-l-[3px] border-accent bg-bg px-4 py-3 text-[16px]' : 'text-[14px]',
              b.d.text ? 'text-ink' : 'text-ink-dim',
            ]"
          >
            {{ b.d.text ? r(b.d.text) : hint(b) }}
          </p>
        </div>

        <div
          v-if="b.t === 'feind' && b.d.enemies?.some(e => e.unit || e.equip)"
          class="mt-2 overflow-x-auto rounded-md border border-line"
        >
          <table class="w-full border-collapse text-[13px]">
            <thead>
              <tr class="text-left">
                <th
                  v-for="h in ['Einheit', 'Stärke', 'Ausrüstung', 'Ort']"
                  :key="h"
                  class="border-b border-line px-3 py-2 font-mono text-[10px] font-normal uppercase tracking-[0.12em] text-ink-muted"
                >
                  {{ h }}
                </th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="(e, i) in b.d.enemies.filter(e => e.unit || e.equip)"
                :key="i"
                class="border-b border-line last:border-b-0"
              >
                <td class="px-3 py-2 font-semibold">
                  {{ r(e.unit) }}
                </td>
                <td class="px-3 py-2">
                  {{ r(e.strength) }}
                </td>
                <td class="px-3 py-2">
                  {{ r(e.equip) }}
                </td>
                <td class="px-3 py-2">
                  {{ r(e.where) }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- Ziele -->
        <div
          v-if="b.t === 'ziele'"
          class="flex flex-col gap-1.5"
        >
          <p class="m-0 text-[14px] font-semibold text-ink-soft">
            {{ letter }} Ziele
          </p>
          <ul class="m-0 flex list-none flex-col gap-1.5 p-0 text-[14px]">
            <li
              v-for="(g, i) in (b.d.goals ?? []).filter(g => g.text.trim() || preview)"
              :key="i"
              class="flex items-baseline gap-2"
            >
              <EuChip
                size="s"
                :variant="g.kind === 'haupt' ? 'ok' : g.kind === 'neben' ? 'muted' : 'dim'"
              >
                {{ GOAL_LABEL[g.kind] }}
              </EuChip>
              <span :class="g.text ? '' : 'text-ink-dim'">{{ g.text ? r(g.text) : '[Ziel]' }}</span>
            </li>
          </ul>
        </div>

        <!-- Phasen -->
        <div
          v-if="b.t === 'phasen'"
          class="flex flex-col gap-1.5"
        >
          <p class="m-0 text-[14px] font-semibold text-ink-soft">
            {{ letter }} Phasen
          </p>
          <ol
            class="m-0 grid list-none gap-2 p-0"
            :class="b.lay === 'liste' ? 'grid-cols-1' : 'grid-cols-[repeat(auto-fit,minmax(200px,1fr))]'"
          >
            <li
              v-for="(ph, i) in b.d.phases"
              :key="i"
              class="flex flex-col gap-1 rounded-md border border-line border-t-[3px] border-t-accent bg-bg px-3 py-2.5"
            >
              <span class="font-mono text-[11px] tracking-[0.08em] text-accent-text">PHASE {{ String(i + 1).padStart(2, '0') }}</span>
              <strong class="text-[14px] uppercase">{{ r(ph.name) }}</strong>
              <span
                v-if="ph.trigger"
                class="text-[12px] text-ink-muted"
              >{{ r(ph.trigger) }}</span>
              <span
                v-if="ph.text"
                class="whitespace-pre-line text-[13px] text-ink-soft"
              >{{ r(ph.text) }}</span>
            </li>
          </ol>
        </div>

        <!-- Aufträge je Team -->
        <div
          v-if="b.t === 'tasks'"
          class="flex flex-col gap-1.5"
        >
          <p class="m-0 text-[14px] font-semibold text-ink-soft">
            {{ letter }} Aufträge an Teileinheiten
          </p>
          <dl
            v-if="teams.length"
            class="m-0 grid grid-cols-[150px_minmax(0,1fr)] rounded-md border border-line text-[14px]"
          >
            <template
              v-for="t in teams"
              :key="t.key"
            >
              <dt class="border-b border-line px-3 py-2.5 font-display text-[15px] font-bold uppercase [&:nth-last-child(2)]:border-b-0">
                {{ t.name }}
              </dt>
              <dd
                class="m-0 whitespace-pre-line border-b border-line px-3 py-2.5 last:border-b-0"
                :class="b.d.tasks?.[t.key] ? '' : 'text-ink-dim'"
              >
                {{ b.d.tasks?.[t.key] ? r(b.d.tasks[t.key]) : `[Auftrag für ${t.name}]` }}
              </dd>
            </template>
          </dl>
          <p
            v-else
            class="m-0 text-[14px] text-ink-dim"
          >
            Teams kommen aus der Slotliste.
          </p>
        </div>

        <!-- Einsatzunterstützung (WUN-61) und eigene Felder -->
        <dl
          v-if="b.t === 'unterstuetzung' || b.t === 'felder'"
          class="m-0 flex flex-col gap-2"
        >
          <div
            v-for="(row, i) in (b.d.rows ?? []).filter(x => x.text.trim() || preview)"
            :key="i"
            :class="ROW"
          >
            <dt class="text-ink-muted">
              {{ row.label || '–' }}
            </dt>
            <dd
              class="m-0 whitespace-pre-line"
              :class="row.text ? '' : 'text-ink-dim'"
            >
              {{ row.text ? r(row.text) : '–' }}
            </dd>
          </div>
        </dl>

        <!-- Fahrzeuge & Fuhrpark (WUN-59) -->
        <div
          v-if="b.t === 'fahrzeuge'"
          class="flex flex-col gap-2"
        >
          <p class="m-0 text-[14px] font-semibold text-ink-soft">
            {{ letter }} Fahrzeuge &amp; Fuhrpark
            <span class="font-normal text-ink-muted">· {{ vehicleRows(b).reduce((a, r) => a + r.count, 0) }} Fahrzeuge</span>
          </p>
          <p
            v-if="b.d.text"
            class="m-0 whitespace-pre-line text-[14px]"
          >
            {{ r(b.d.text) }}
          </p>
          <div
            v-if="b.lay === 'tabelle'"
            class="overflow-x-auto rounded-md border border-line"
          >
            <table class="w-full border-collapse text-[13px]">
              <thead>
                <tr class="text-left">
                  <th
                    v-for="h in ['Fahrzeug', 'Anzahl', 'Art', 'Besatzung', 'Passagiere', 'Bewaffnung', 'Zuordnung', 'Hinweis']"
                    :key="h"
                    class="border-b border-line px-3 py-2 font-mono text-[10px] font-normal uppercase tracking-[0.12em] text-ink-muted"
                  >
                    {{ h }}
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="(x, i) in vehicleRows(b)"
                  :key="i"
                  class="border-b border-line last:border-b-0"
                >
                  <td class="px-3 py-2 font-semibold">
                    {{ x.name }}
                    <EuChip
                      v-if="x.dlc"
                      size="s"
                    >
                      {{ x.dlc }}
                    </EuChip>
                  </td>
                  <td class="px-3 py-2 font-mono">
                    {{ x.count }}
                  </td>
                  <td class="px-3 py-2">
                    {{ vk.name(x.kind) }}
                  </td>
                  <td class="px-3 py-2 font-mono">
                    {{ x.crew ?? '–' }}
                  </td>
                  <td class="px-3 py-2 font-mono">
                    {{ x.passengers ?? '–' }}
                  </td>
                  <td class="px-3 py-2">
                    <BriefingVehicleArms
                      v-if="x.arms.length"
                      :arms="x.arms"
                      :custom="x.custom"
                    />
                    <template v-else>
                      –
                    </template>
                  </td>
                  <td class="px-3 py-2">
                    {{ teamName(x.assign) }}
                  </td>
                  <td class="px-3 py-2">
                    {{ r(x.note) }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <template v-else>
            <div
              v-for="g in (b.lay === 'teams' ? vehicleGroups(b) : [{ key: '', name: '', rows: vehicleRows(b) }])"
              :key="g.key"
              class="flex flex-col gap-1.5"
            >
              <p
                v-if="g.name"
                class="m-0 font-mono text-[11px] uppercase tracking-[0.1em] text-accent-text"
              >
                {{ g.name }}
              </p>
              <div class="grid grid-cols-[repeat(auto-fill,minmax(300px,1fr))] gap-2">
                <div
                  v-for="(x, i) in g.rows"
                  :key="i"
                  class="grid grid-cols-[96px_minmax(0,1fr)] content-start gap-x-3 gap-y-2 rounded-md border border-line bg-bg p-2"
                  data-testid="vehicle-card"
                >
                  <span class="flex h-16 w-24 shrink-0 items-center justify-center overflow-hidden rounded-sm bg-surface-100">
                    <img
                      v-if="x.image"
                      :src="x.image"
                      :alt="x.name"
                      loading="lazy"
                      class="h-full w-full object-cover"
                    >
                    <BriefingVehicleMotif
                      v-else
                      :kind="x.kind"
                      :own="x.free"
                    />
                  </span>
                  <span class="flex min-w-0 flex-col gap-0.5 text-[12px]">
                    <strong class="flex items-baseline justify-between gap-2 text-[14px]">
                      <span class="truncate">{{ x.name }}</span>
                      <span class="font-mono text-accent-text">×{{ x.count }}</span>
                    </strong>
                    <span class="flex flex-wrap items-center gap-x-1.5 text-ink-muted">{{ vk.name(x.kind) }}{{ x.free ? ' · Freitext' : '' }}<EuChip
                      v-if="x.custom"
                      size="s"
                      variant="pending"
                      data-testid="vehicle-arms-custom"
                    >Für diese Mission</EuChip></span>
                    <BriefingVehicleSeats
                      :crew="x.crew"
                      :passengers="x.passengers"
                    />
                  </span>
                  <span class="col-span-2 flex min-w-0 flex-col gap-1.5 text-[12px] empty:hidden">
                    <BriefingVehicleArms :arms="x.arms" />
                    <span
                      v-if="b.lay !== 'teams' || x.dlc"
                      class="flex flex-wrap gap-1"
                    >
                      <EuChip
                        v-if="b.lay !== 'teams'"
                        size="s"
                        :variant="x.assign === VEHICLE_POOL ? 'ok' : 'muted'"
                      >{{ teamName(x.assign) }}</EuChip>
                      <EuChip
                        v-if="x.dlc"
                        size="s"
                      >DLC {{ x.dlc }}</EuChip>
                    </span>
                    <span
                      v-if="x.note"
                      class="text-ink-soft"
                    >{{ r(x.note) }}</span>
                  </span>
                </div>
              </div>
            </div>
          </template>
          <p
            v-if="vehicleRows(b).length"
            class="m-0 text-[12px] text-ink-muted"
            data-testid="vehicle-sum"
          >
            {{ vehicleSum(b).count }} Fahrzeuge · zusammen <b class="font-mono font-medium text-ink">{{ vehicleSum(b).crew }}</b> Besatzung + <b class="font-mono font-medium text-ink">{{ vehicleSum(b).passengers }}</b> Passagiere{{ vehicleSum(b).free ? ' · ohne Freitext-Fahrzeuge' : '' }}
          </p>
        </div>

        <!-- Funkplan: live von der Missionsseite -->
        <div
          v-if="b.t === 'funk'"
          class="flex flex-col gap-2"
        >
          <p class="m-0 text-[14px] font-semibold text-ink-soft">
            {{ letter }} Funkplan
          </p>
          <slot name="funk">
            <p class="m-0 text-[13px] text-ink-dim">
              Netze, Geräte und Kanäle kommen aus dem Funkplan der Slotliste.
            </p>
          </slot>
          <p
            v-if="b.d.text"
            class="m-0 whitespace-pre-line text-[14px]"
          >
            {{ r(b.d.text) }}
          </p>
        </div>

        <!-- Codewörter -->
        <div
          v-if="b.t === 'codes'"
          class="flex flex-col gap-2"
        >
          <p class="m-0 text-[14px] font-semibold text-ink-soft">
            {{ letter }} Codewörter &amp; Erkennung
          </p>
          <div
            v-if="b.d.codes?.some(c => c.code.trim())"
            class="overflow-x-auto rounded-md border border-line"
          >
            <table class="w-full border-collapse text-[13px]">
              <tbody>
                <tr
                  v-for="(c, i) in b.d.codes.filter(c => c.code.trim())"
                  :key="i"
                  class="border-b border-line last:border-b-0"
                >
                  <td class="w-40 px-3 py-2 font-mono font-medium">
                    {{ c.code }}
                  </td>
                  <td class="px-3 py-2">
                    {{ r(c.meaning) }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <p
            v-if="b.d.text"
            class="m-0 whitespace-pre-line text-[14px]"
          >
            {{ r(b.d.text) }}
          </p>
        </div>

        <!-- Kommandokette (live) -->
        <div
          v-if="b.t === 'kette'"
          class="flex flex-col gap-1.5"
        >
          <p class="m-0 text-[14px] font-semibold text-ink-soft">
            {{ letter }} Kommandokette
          </p>
          <dl class="m-0 flex flex-col gap-1">
            <div
              v-for="c in chain"
              :key="c.label"
              :class="ROW"
            >
              <dt class="text-ink-muted">
                {{ c.label }}
              </dt>
              <dd
                class="m-0"
                :class="c.value ? 'font-semibold' : 'text-ink-dim'"
              >
                {{ c.value || 'offen' }}
              </dd>
            </div>
          </dl>
        </div>

        <!-- ROE -->
        <div
          v-if="b.t === 'roe' && b.d.status"
          class="flex flex-col gap-2"
        >
          <p class="m-0 text-[14px] font-semibold text-ink-soft">
            {{ letter }} Einsatzregeln (ROE)
          </p>
          <div class="flex flex-wrap items-center gap-3">
            <span
              class="rounded-sm border-2 px-3 py-1 font-display text-[16px] font-bold uppercase"
              :class="ROE_CLS[b.d.status]"
            >{{ ROE_LABEL[b.d.status].name }}</span>
            <span class="text-[13px] text-ink-muted">{{ ROE_LABEL[b.d.status].text }}</span>
          </div>
          <p
            v-if="b.d.text"
            class="m-0 whitespace-pre-line text-[14px]"
          >
            {{ r(b.d.text) }}
          </p>
        </div>

        <!-- Loadout (live) -->
        <div
          v-if="b.t === 'loadout'"
          class="flex flex-col gap-1.5"
        >
          <p class="m-0 text-[14px] font-semibold text-ink-soft">
            {{ letter }} Ausrüstung &amp; Loadout
          </p>
          <dl class="m-0 flex flex-col gap-1">
            <div :class="ROW">
              <dt class="text-ink-muted">
                Loadout
              </dt>
              <dd class="m-0">
                {{ v('Loadout') || '–' }}
              </dd>
            </div>
            <div :class="ROW">
              <dt class="text-ink-muted">
                DLC
              </dt>
              <dd class="m-0">
                {{ v('DLC') || '–' }}
              </dd>
            </div>
            <div
              v-if="b.d.text"
              :class="ROW"
            >
              <dt class="text-ink-muted">
                Besonderheiten
              </dt>
              <dd class="m-0 whitespace-pre-line">
                {{ r(b.d.text) }}
              </dd>
            </div>
          </dl>
        </div>

        <!-- Zeitplan (live + eigene Zeilen) -->
        <div
          v-if="b.t === 'ablauf'"
          class="flex flex-col gap-1.5"
        >
          <p class="m-0 text-[14px] font-semibold text-ink-soft">
            {{ letter }} Zeitplan des Abends
          </p>
          <ul
            v-if="scheduleRows(b).length"
            class="m-0 flex list-none flex-col rounded-md border border-line p-0 text-[14px]"
          >
            <li
              v-for="(x, i) in scheduleRows(b)"
              :key="i"
              class="flex gap-4 border-b border-line px-3 py-2 last:border-b-0"
            >
              <span class="w-14 shrink-0 font-mono text-[13px] text-accent-text">{{ x.time }}</span>
              <span>{{ r(x.text) }}</span>
            </li>
          </ul>
          <p
            v-else
            class="m-0 text-[13px] text-ink-dim"
          >
            {{ draft ? 'Der Ablauf des Abends erscheint nach dem Veröffentlichen.' : 'Kein Ablauf hinterlegt.' }}
          </p>
        </div>

        <!-- Regeln / Checkliste -->
        <div
          v-if="b.t === 'regeln'"
          class="flex flex-col gap-1.5"
        >
          <p class="m-0 text-[14px] font-semibold text-ink-soft">
            {{ letter }} Missionsregeln
          </p>
          <ul class="m-0 flex list-none flex-col gap-1 p-0 text-[14px]">
            <li
              v-for="(x, i) in (b.d.items ?? []).filter(x => x.trim())"
              :key="i"
              class="flex items-baseline gap-2"
            >
              <EuGlyph
                name="chevron-right"
                class="text-accent-text"
              />
              <span>{{ r(x) }}</span>
            </li>
          </ul>
        </div>
        <div
          v-if="b.t === 'checkliste'"
          class="flex flex-col gap-1.5"
        >
          <p class="m-0 text-[14px] font-semibold text-ink-soft">
            {{ letter }} Checkliste vor dem Start
          </p>
          <ul class="m-0 flex list-none flex-col gap-1.5 p-0">
            <li
              v-for="(x, i) in (b.d.items ?? []).filter(x => x.trim())"
              :key="i"
            >
              <EuCheckLabel
                :model-value="!!checks[checkKey(b, i)]"
                class="text-[14px] text-ink"
                @update:model-value="(on: boolean) => toggleCheck(checkKey(b, i), on)"
              >
                {{ r(x) }}
              </EuCheckLabel>
            </li>
          </ul>
          <p class="m-0 text-[12px] text-ink-dim">
            Die Haken merkt sich nur dein Browser.
          </p>
        </div>

        <!-- Lagekarte an dieser Stelle -->
        <div
          v-if="b.t === 'karte'"
          class="flex flex-col gap-1.5"
        >
          <p class="m-0 text-[14px] font-semibold text-ink-soft">
            {{ letter }} Lagekarte
          </p>
          <slot name="karte">
            <p class="m-0 rounded-md border border-dashed border-line-strong px-3 py-4 text-[13px] text-ink-dim">
              Hier erscheint die Lagekarte aus PLANOPS, sobald ein Link eingetragen ist.
            </p>
          </slot>
        </div>

        <!-- Bild -->
        <figure
          v-if="b.t === 'bild'"
          class="m-0 grid gap-3"
          :class="b.lay === 'halb' ? 'grid-cols-2 max-sm:grid-cols-1' : 'grid-cols-1'"
        >
          <a
            v-if="att(b.d.att)"
            :href="att(b.d.att)!.url"
            target="_blank"
            rel="noopener"
            class="block overflow-hidden rounded-md border border-line bg-bg"
          >
            <img
              :src="att(b.d.att)!.url"
              :alt="b.d.caption || att(b.d.att)!.title"
              loading="lazy"
              class="block max-h-[520px] w-full object-contain"
            >
          </a>
          <p
            v-else
            class="m-0 rounded-md border border-dashed border-line-strong px-3 py-6 text-center text-[13px] text-ink-dim"
          >
            Bild wählen (Anlagen)
          </p>
          <figcaption class="flex flex-col gap-1 text-[13px] text-ink-muted">
            <span>{{ b.d.caption || att(b.d.att)?.title }}</span>
            <span
              v-if="b.d.text"
              class="whitespace-pre-line text-[14px] text-ink"
            >{{ r(b.d.text) }}</span>
          </figcaption>
        </figure>

        <!-- Bildergruppe -->
        <div
          v-if="b.t === 'galerie'"
          class="flex flex-col gap-1.5"
        >
          <p
            v-if="b.d.title"
            class="m-0 text-[14px] font-semibold text-ink-soft"
          >
            {{ letter }} {{ b.d.title }}
          </p>
          <div class="grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-2">
            <a
              v-for="a in (b.d.atts ?? []).map(att).filter(x => !!x)"
              :key="a!.id"
              :href="a!.url"
              target="_blank"
              rel="noopener"
              class="flex flex-col gap-1 text-[12px] text-ink-muted no-underline"
            >
              <img
                :src="a!.url"
                :alt="a!.title"
                loading="lazy"
                class="block aspect-[4/3] w-full rounded-md border border-line bg-bg object-cover"
              >
              {{ a!.title }}
            </a>
          </div>
        </div>

        <!-- Weiterführendes (WUN-60): Links + Dokumente -->
        <div
          v-if="b.t === 'lesen'"
          class="flex flex-col gap-2"
          data-testid="block-lesen"
        >
          <p
            v-if="b.d.title"
            class="m-0 text-[14px] font-semibold text-ink-soft"
          >
            {{ letter }} {{ b.d.title }}
          </p>
          <p
            v-if="b.d.text"
            class="m-0 whitespace-pre-line text-[14px]"
          >
            {{ r(b.d.text) }}
          </p>
          <MissionBriefingReading
            v-if="b.d.links?.some(l => l.url.trim())"
            :links="b.d.links.filter(l => l.url.trim()).map(l => ({ title: l.title.trim() || l.url, url: l.url }))"
            bare
          />
          <ul
            v-if="(b.d.atts ?? []).some(x => att(x))"
            class="m-0 flex list-none flex-col gap-1 p-0"
          >
            <li
              v-for="a in (b.d.atts ?? []).map(att).filter(x => !!x)"
              :key="a!.id"
            >
              <a
                :href="a!.url"
                target="_blank"
                rel="noopener"
                class="flex items-center gap-3 rounded-sm px-2 py-2 text-ink no-underline hover:bg-surface-300"
                data-testid="reading-doc-link"
              >
                <EuGlyph
                  name="paperclip"
                  class="text-ink-muted"
                />
                <span class="flex min-w-0 flex-col">
                  <span class="text-[14px]">{{ a!.title }}</span>
                  <span class="font-mono text-[11px] text-ink-dim">{{ briefingFileType(a!.mime ?? '')?.label ?? 'Datei' }}</span>
                </span>
              </a>
            </li>
          </ul>
        </div>

        <!-- Hinweis-Kasten -->
        <div
          v-if="b.t === 'hinweis' && b.d.level"
          class="flex flex-col gap-1 rounded-md border px-4 py-3 text-[14px]"
          :class="NOTE_CLS[b.d.level]"
        >
          <span class="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">{{ NOTE_LABEL[b.d.level] }}</span>
          <strong v-if="b.d.title">{{ r(b.d.title) }}</strong>
          <span
            class="whitespace-pre-line"
            :class="b.d.text ? '' : 'text-ink-dim'"
          >{{ b.d.text ? r(b.d.text) : '[Text]' }}</span>
        </div>

        <!-- Funkspruch -->
        <div
          v-if="b.t === 'funkspruch'"
          class="flex flex-col gap-1.5 rounded-md border border-line border-l-[3px] border-l-accent bg-bg px-4 py-3 font-mono text-[13px]"
        >
          <span class="text-[11px] uppercase tracking-[0.12em] text-accent-text">// {{ b.d.from || 'Funkspruch' }}</span>
          <span
            class="whitespace-pre-line"
            :class="b.d.text ? 'text-ink' : 'text-ink-dim'"
          >{{ b.d.text ? r(b.d.text) : '[Funkspruch]' }}</span>
        </div>

        <!-- Tabelle -->
        <div
          v-if="b.t === 'tabelle'"
          class="flex flex-col gap-1.5"
        >
          <p
            v-if="b.d.title"
            class="m-0 text-[14px] font-semibold text-ink-soft"
          >
            {{ letter }} {{ r(b.d.title) }}
          </p>
          <div class="overflow-x-auto rounded-md border border-line">
            <table class="w-full border-collapse text-[13px]">
              <thead>
                <tr class="text-left">
                  <th
                    v-for="(c, i) in b.d.cols"
                    :key="i"
                    class="border-b border-line px-3 py-2 font-mono text-[10px] font-normal uppercase tracking-[0.12em] text-ink-muted"
                  >
                    {{ c }}
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="(row, i) in (b.d.cells ?? []).filter(x => x.some(c => c.trim()) || preview)"
                  :key="i"
                  class="border-b border-line last:border-b-0"
                >
                  <td
                    v-for="(c, j) in row"
                    :key="j"
                    class="whitespace-pre-line px-3 py-2"
                  >
                    {{ r(c) }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <hr
          v-if="b.t === 'trenner'"
          class="m-0 border-0 border-t border-dashed border-line-strong"
        >

        <p
          v-if="preview && empty(b) && b.t !== 'bild'"
          class="m-0 mt-1 font-mono text-[10px] uppercase tracking-[0.1em] text-ink-dim"
        >
          Leer – wird nicht angezeigt
        </p>
      </div>
    </section>
  </div>
</template>
