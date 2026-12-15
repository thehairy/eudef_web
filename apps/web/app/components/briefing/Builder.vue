<script setup lang="ts">
/**
 * Briefing-Baukasten (WUN-62, Feature-Schalter briefing.builder), rechte Spalte wie im Mockup: Prüfliste und Bausteine
 * in Reihenfolge, je Baustein Reiter Inhalt, Darstellung und Sichtbarkeit. Bibliothek (BriefingLibrary) und Aufbau-Vorlagen
 * (BriefingLayoutBar) stellt die Briefing-Seite links bzw. oben dazu.
 * Prüfliste: Fehler sperren das Speichern (prüft der Server noch einmal), Hinweise nicht; leere Bausteine stehen in einer Zeile.
 */
import {
  BLOCK_GROUPS, BLOCK_SPECS, blockTitle, BRIEFING_BLOCK_MAX, type BriefingBlock, blockVis, BLOCK_VIS_FROM_LABEL, BLOCK_VIS_WHO_LABEL, type BriefingBlockType,
  briefingIssues, type BriefingPhase, type VehicleKind, type EventType, isBlockEmpty, newBlock, sectionNumbers,
} from '@eudef/domain'
import type { CatalogVehicleView, Snippet } from './BlockEdit.vue'

const blocks = defineModel<BriefingBlock[]>({ required: true })
const props = defineProps<{
  teams: { key: string, name: string }[]
  attachments?: { id: number, ref?: number, title: string, url: string, mime?: string, bytes?: number }[]
  snippets: Record<string, Snippet[]>
  phaseTemplates: { key: string, label: string, phases: BriefingPhase[] }[]
  eventType?: EventType | null
  mapView?: boolean
  draft?: boolean
  vehicleCatalog?: CatalogVehicleView[]
  addToCatalog?: ((name: string, kind: VehicleKind) => Promise<number | null>) | null
  /** Pflicht-DLCs der Mission (Hinweis bei Fahrzeugen mit anderem DLC) */
  missionDlcs?: string[]
}>()
/** Aufgeklappter Baustein (die Bibliothek fügt darunter ein) */
const open = defineModel<string | null>('open', { default: null })
type BlockTab = 'inhalt' | 'darstellung' | 'sichtbarkeit'
const tab = ref<BlockTab>('inhalt')
const TABS = (b: BriefingBlock): { key: BlockTab, label: string }[] => [
  { key: 'inhalt', label: 'Inhalt' },
  ...(BLOCK_SPECS[b.t].lays ? [{ key: 'darstellung' as const, label: 'Darstellung' }] : []),
  { key: 'sichtbarkeit', label: 'Sichtbarkeit' },
]
const teamName = (k: string) => props.teams.find(t => t.key === k)?.name ?? k
function toggle(id: string) {
  open.value = open.value === id ? null : id
  tab.value = 'inhalt'
}

/* Einfügen aus der Bibliothek */
const present = computed(() => new Set(blocks.value.map(b => b.t)))
const full = computed(() => blocks.value.length >= BRIEFING_BLOCK_MAX)
const canAdd = (t: BriefingBlockType) => !full.value && !(BLOCK_SPECS[t].once && present.value.has(t))
function add(t: BriefingBlockType) {
  if (!canAdd(t)) return
  const b = newBlock(t)
  const i = open.value ? blocks.value.findIndex(x => x.id === open.value) : -1
  if (i >= 0) blocks.value.splice(i + 1, 0, b)
  else blocks.value.push(b)
  open.value = b.id
  tab.value = 'inhalt'
  nextTick(() => document.querySelector(`[data-builder-block="${b.id}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }))
}

/* Reihenfolge: Pfeile und Ziehen */
function move(i: number, dir: number) {
  const j = i + dir
  const list = blocks.value
  if (j < 0 || j >= list.length) return
  ;[list[i], list[j]] = [list[j]!, list[i]!]
}
const dragFrom = ref<number | null>(null)
const dragOver = ref<number | null>(null)
function onDrop(i: number) {
  const from = dragFrom.value
  dragFrom.value = null
  dragOver.value = null
  if (from === null || from === i) return
  const [x] = blocks.value.splice(from, 1)
  blocks.value.splice(i, 0, x!)
}
function duplicate(i: number) {
  const b = blocks.value[i]
  if (!b || full.value || BLOCK_SPECS[b.t].once) return
  const copy = { ...JSON.parse(JSON.stringify(b)) as BriefingBlock, id: newBlock(b.t).id }
  blocks.value.splice(i + 1, 0, copy)
}
function remove(i: number) {
  const [b] = blocks.value.splice(i, 1)
  if (b && open.value === b.id) open.value = null
}

/* Prüfliste */
const issues = computed(() => briefingIssues(blocks.value, {
  type: props.eventType ?? null,
  attachments: props.draft ? undefined : (props.attachments ?? []).map(a => a.ref!).filter(Boolean),
  vehicles: props.vehicleCatalog,
  missionDlcs: props.missionDlcs,
}))
const errors = computed(() => issues.value.filter(i => i.level === 'error'))
/** Einzelne Punkte; leere Bausteine fasst eine Zeile zusammen (sie tragen in der Liste den Chip „leer“) */
const listed = computed(() => issues.value.filter(i => i.kind !== 'empty'))
const empties = computed(() => issues.value.filter(i => i.kind === 'empty'))
const emptiesOpen = ref(false)
const hintCount = computed(() => issues.value.length - errors.value.length)
defineExpose({ errors, add })
function jump(id: string | undefined) {
  if (!id) return
  open.value = id
  tab.value = 'inhalt'
  nextTick(() => document.querySelector(`[data-builder-block="${id}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }))
}
/** Nummer eines Abschnitts wie in der Ansicht (nur eingeblendete zählen) */
const sectionNo = computed(() => sectionNumbers(blocks.value.filter(b => b.on)))
/** Sichtbarkeit als Chips: wer, ab wann, Teams, Gäste */
function visTags(b: BriefingBlock): string[] {
  const v = blockVis(b)
  return [
    ...(v.who !== 'alle' ? [BLOCK_VIS_WHO_LABEL[v.who]] : []),
    ...(v.from !== 'sofort' ? [BLOCK_VIS_FROM_LABEL[v.from]] : []),
    ...(v.teams.length ? [v.teams.length === 1 ? teamName(v.teams[0]!) : `${v.teams.length} Teams`] : []),
    ...(v.gast ? ['Auch Gäste'] : []),
  ]
}
/** Untertitel der Zeile wie im Mockup: Gruppe (bzw. „Abschnitt“), live, gewählte Darstellung */
function meta(b: BriefingBlock): string[] {
  const s = BLOCK_SPECS[b.t]
  const lay = s.lays && b.lay ? s.lays.find(l => l[0] === b.lay)?.[1] : undefined
  return [b.t === 'abschnitt' ? (sectionNo.value.get(b.id)?.lvl === 2 ? 'Abschnitt · Ebene 2' : 'Abschnitt') : BLOCK_GROUPS[s.group], ...(s.live ? ['live'] : []), ...(lay ? [lay] : [])]
}
</script>

<template>
  <div
    class="flex min-w-0 flex-col gap-4"
    data-testid="briefing-builder"
  >
    <EuCard data-testid="builder-issues">
      <template #head>
        <EuLabel>PRÜFLISTE</EuLabel>
      </template>
      <template #aside>
        <EuChip
          size="s"
          :variant="errors.length ? 'danger' : issues.length ? 'gold' : 'ok'"
        >
          {{ errors.length ? `${errors.length} Fehler` : hintCount ? `${hintCount} ${hintCount === 1 ? 'Hinweis' : 'Hinweise'}` : 'Alles in Ordnung' }}
        </EuChip>
      </template>
      <p
        v-if="!issues.length"
        class="m-0 px-5 py-3 text-[12px] text-ink-muted"
      >
        Keine Fehler und keine Hinweise.
      </p>
      <div
        v-for="(x, i) in listed"
        :key="i"
        class="flex items-center justify-between gap-3 border-b border-line px-5 py-2 text-[13px] last:border-b-0"
        :data-level="x.level"
      >
        <span>
          <strong :class="x.level === 'error' ? 'text-danger-text' : 'text-warn-text'">{{ x.level === 'error' ? 'Fehler:' : 'Hinweis:' }}</strong>
          <span class="ml-1 text-ink-soft">{{ x.text }}</span>
        </span>
        <EuButton
          v-if="x.id"
          size="s"
          variant="ghost"
          class="shrink-0"
          @click="jump(x.id)"
        >
          Zum Baustein
        </EuButton>
      </div>
      <div
        v-if="empties.length"
        class="flex flex-col gap-1.5 px-5 py-2 text-[13px]"
        data-level="warn"
        data-testid="builder-empties"
      >
        <span class="flex flex-wrap items-center justify-between gap-3">
          <span>
            <strong class="text-warn-text">Hinweis:</strong>
            <span class="ml-1 text-ink-soft">{{ empties.length === 1 ? '1 Baustein ist leer' : `${empties.length} Bausteine sind leer` }} und {{ empties.length === 1 ? 'wird' : 'werden' }} nicht angezeigt.</span>
          </span>
          <EuButton
            size="s"
            variant="ghost"
            :aria-expanded="emptiesOpen"
            @click="emptiesOpen = !emptiesOpen"
          >
            {{ emptiesOpen ? 'Weniger' : 'Welche?' }}
          </EuButton>
        </span>
        <span
          v-if="emptiesOpen"
          class="flex flex-wrap gap-1.5"
        >
          <button
            v-for="x in empties"
            :key="x.id"
            type="button"
            class="cursor-pointer rounded-sm border border-line-control bg-bg px-2 py-0.5 text-[12px] text-ink hover:border-accent"
            @click="jump(x.id)"
          >
            {{ blockTitle(blocks.find(b => b.id === x.id)!) }}
          </button>
        </span>
      </div>
    </EuCard>

    <EuCard>
      <template #head>
        <EuLabel>BAUSTEINE</EuLabel>
      </template>
      <template #aside>
        <span class="text-[12px] text-ink-muted max-sm:hidden">Ziehen oder ↑↓ zum Sortieren</span>
      </template>
      <p
        v-if="!blocks.length"
        class="m-0 px-5 py-8 text-center text-[13px] text-ink-muted"
      >
        Noch keine Bausteine. Aus der Bibliothek wählen oder oben eine Vorlage übernehmen.
      </p>
      <ol class="m-0 list-none p-0">
        <li
          v-for="(b, i) in blocks"
          :key="b.id"
          class="border-b border-line last:border-b-0"
          :class="[
            open === b.id ? 'bg-surface-300' : b.t === 'abschnitt' ? 'bg-accent-soft/40' : '',
            dragOver === i && dragFrom !== i ? 'shadow-[inset_0_2px_0_var(--color-accent)]' : '',
            dragFrom === i ? 'opacity-40' : '',
          ]"
          :data-builder-block="b.id"
          :data-testid="`builder-block-${b.t}`"
          @dragover.prevent="dragOver = i"
          @dragleave="dragOver = dragOver === i ? null : dragOver"
          @drop.prevent="onDrop(i)"
        >
          <div
            class="flex items-center gap-2.5 py-2 pr-3"
            :class="sectionNo.get(b.id)?.lvl === 2 ? 'pl-8' : 'pl-3'"
          >
            <span
              draggable="true"
              class="flex min-h-9 cursor-grab items-center text-ink-dim"
              title="Ziehen zum Verschieben"
              aria-hidden="true"
              @dragstart="dragFrom = i"
              @dragend="dragFrom = null; dragOver = null"
            ><EuGlyph name="grip" /></span>
            <input
              v-model="b.on"
              type="checkbox"
              class="m-0 size-4.5 shrink-0 cursor-pointer accent-accent"
              :aria-label="`${blockTitle(b)} anzeigen`"
              data-testid="builder-on"
            >
            <button
              type="button"
              class="flex min-w-0 flex-1 cursor-pointer flex-col items-start gap-0.5 border-0 bg-transparent p-0 text-left text-ink"
              :aria-expanded="open === b.id"
              @click="toggle(b.id)"
            >
              <strong
                class="text-[14px]"
                :class="b.on ? '' : 'text-ink-dim line-through'"
              ><span
                v-if="sectionNo.get(b.id)"
                class="text-accent-text"
              >{{ `${sectionNo.get(b.id)?.num} ` }}</span>{{ blockTitle(b) }}</strong>
              <span class="flex flex-wrap items-center gap-1.5 text-[12px] text-ink-muted">
                <span
                  v-for="m in meta(b)"
                  :key="m"
                >{{ m }}</span>
                <EuChip
                  v-for="t in visTags(b)"
                  :key="t"
                  size="s"
                  variant="rule"
                  data-testid="builder-vis-chip"
                >{{ t }}</EuChip>
                <EuChip
                  v-if="b.on && b.t !== 'abschnitt' && isBlockEmpty(b)"
                  size="s"
                  variant="dim"
                >Leer</EuChip>
              </span>
            </button>
            <span class="flex shrink-0 gap-0.5">
              <EuButton
                size="icon"
                variant="ghost"
                :aria-label="`${blockTitle(b)} nach oben`"
                :disabled="i === 0"
                @click="move(i, -1)"
              ><EuGlyph name="chevron-up" /></EuButton>
              <EuButton
                size="icon"
                variant="ghost"
                :aria-label="`${blockTitle(b)} nach unten`"
                :disabled="i === blocks.length - 1"
                @click="move(i, 1)"
              ><EuGlyph name="chevron-down" /></EuButton>
              <EuButton
                size="icon"
                variant="ghost"
                :aria-label="`${blockTitle(b)} verdoppeln`"
                :disabled="full || !!BLOCK_SPECS[b.t].once"
                @click="duplicate(i)"
              ><EuGlyph name="copy" /></EuButton>
              <EuButton
                size="icon"
                variant="ghost"
                :aria-label="`${blockTitle(b)} entfernen`"
                @click="remove(i)"
              ><EuGlyph name="x" /></EuButton>
            </span>
          </div>
          <div
            v-if="open === b.id"
            class="flex flex-col gap-3 border-t border-line bg-surface-200 px-4 pb-4"
          >
            <EuTabs
              v-model="tab"
              :items="TABS(b)"
              label="Baustein"
              :presence="false"
              testid-prefix="builder-tab-"
            />
            <div
              v-if="tab === 'sichtbarkeit'"
              class="pt-3"
            >
              <BriefingVisEdit
                v-model="blocks[i]!"
                :teams="teams"
              />
            </div>
            <div
              v-else-if="tab === 'inhalt'"
              class="flex flex-col gap-3 pt-3"
            >
              <BriefingBlockEdit
                v-model="blocks[i]!"
                :path="`blocks.${i}.d`"
                :teams="teams"
                :attachments="attachments"
                :snippets="snippets"
                :phase-templates="phaseTemplates"
                :map-view="mapView"
                :draft="draft"
                :vehicle-catalog="vehicleCatalog"
                :add-to-catalog="addToCatalog"
              />
              <slot
                v-if="b.t === 'karte'"
                name="karte"
              />
            </div>
            <div
              v-else
              class="grid grid-cols-[repeat(auto-fill,minmax(160px,1fr))] gap-2 pt-3"
              role="radiogroup"
              aria-label="Darstellung"
            >
              <button
                v-for="[k, name, text] in BLOCK_SPECS[b.t].lays ?? []"
                :key="k"
                type="button"
                role="radio"
                :aria-checked="b.lay === k"
                class="flex cursor-pointer flex-col gap-0.5 rounded-md border border-line-control bg-bg px-3 py-2 text-left text-ink aria-checked:border-accent aria-checked:bg-accent-soft"
                @click="b.lay = k"
              >
                <strong class="text-[13px]">{{ name }}</strong>
                <span class="text-[12px] text-ink-muted">{{ text }}</span>
              </button>
            </div>
          </div>
        </li>
      </ol>
    </EuCard>
  </div>
</template>
