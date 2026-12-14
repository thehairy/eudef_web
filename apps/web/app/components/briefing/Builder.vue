<script setup lang="ts">
/**
 * Briefing-Baukasten (WUN-62, Feature-Schalter briefing.builder): Bibliothek links, Bausteine in Reihenfolge rechts,
 * je Baustein Reiter Inhalt, Darstellung und Sichtbarkeit. Aufbau-Vorlagen (eingebaut, für alle, eigene) ersetzen die Liste.
 * Prüfliste: Fehler sperren das Speichern (prüft der Server noch einmal), Hinweise nicht.
 */
import {
  BLOCK_GROUPS, BLOCK_SPECS, type BlockGroup, blockTitle, BRIEFING_BLOCK_MAX, BRIEFING_BLOCK_TYPES, type BriefingBlock, blockVisLabel, isBlockVisDefault, type BriefingBlockType,
  briefingIssues, type BriefingLayout, type BriefingPhase, type VehicleKind, BUILTIN_LAYOUT_INFO, BUILTIN_LAYOUTS, DEFAULT_LAYOUT_BY_TYPE, type EventType, isBlockEmpty, layoutBlocks, newBlock,
} from '@eudef/domain'
import type { CatalogVehicleView, Snippet } from './BlockEdit.vue'

const blocks = defineModel<BriefingBlock[]>({ required: true })
const props = defineProps<{
  teams: { key: string, name: string }[]
  attachments?: { id: number, ref?: number, title: string, url: string, mime?: string, bytes?: number }[]
  snippets: Record<string, Snippet[]>
  phaseTemplates: { key: string, label: string, phases: BriefingPhase[] }[]
  layouts: { global: BriefingLayout[], own: BriefingLayout[], defaults: Partial<Record<EventType, string>> }
  eventType?: EventType | null
  mapView?: boolean
  draft?: boolean
  vehicleCatalog?: CatalogVehicleView[]
  addToCatalog?: ((name: string, kind: VehicleKind) => Promise<number | null>) | null
  /** Pflicht-DLCs der Mission (Hinweis bei Fahrzeugen mit anderem DLC) */
  missionDlcs?: string[]
}>()
const emit = defineEmits<{ saveLayout: [name: string] }>()

const open = ref<string | null>(null)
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

/* Bibliothek */
/** „Weiterführendes“ gehört zu Further Reading (WUN-60) und erscheint nur mit dessen Schalter */
const readingOn = useFeature('briefing.reading')
const groups = computed(() => (Object.keys(BLOCK_GROUPS) as BlockGroup[]).map(g => ({ key: g, label: BLOCK_GROUPS[g], types: BRIEFING_BLOCK_TYPES.filter(t => BLOCK_SPECS[t].group === g && (t !== 'lesen' || readingOn.value)) })))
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

/* Aufbau-Vorlagen */
const defaultLayout = computed(() => (props.eventType ? props.layouts.defaults[props.eventType] ?? DEFAULT_LAYOUT_BY_TYPE[props.eventType] : 'opord'))
const layoutKey = ref(defaultLayout.value)
const confirmLayout = ref(false)
function applyLayout() {
  if (blocks.value.length && !confirmLayout.value) {
    confirmLayout.value = true
    return
  }
  blocks.value = layoutBlocks(layoutKey.value, props.layouts)
  confirmLayout.value = false
  open.value = null
}
const saveName = ref<string | null>(null)
function saveLayout() {
  const name = saveName.value?.trim()
  if (!name) return
  emit('saveLayout', name)
  saveName.value = null
}

/* Prüfliste */
const issues = computed(() => briefingIssues(blocks.value, {
  type: props.eventType ?? null,
  attachments: props.draft ? undefined : (props.attachments ?? []).map(a => a.ref!).filter(Boolean),
  vehicles: props.vehicleCatalog,
  missionDlcs: props.missionDlcs,
}))
const errors = computed(() => issues.value.filter(i => i.level === 'error'))
defineExpose({ errors })
function jump(id: string | undefined) {
  if (!id) return
  open.value = id
  tab.value = 'inhalt'
  nextTick(() => document.querySelector(`[data-builder-block="${id}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }))
}
/** Kurzer Auszug für die eingeklappte Zeile */
function excerpt(b: BriefingBlock): string {
  const d = b.d
  const t = d.text || d.phases?.map(p => p.name).filter(Boolean).join(' · ') || d.rows?.map(r => r.label).filter(Boolean).join(' · ')
    || d.goals?.map(g => g.text).filter(Boolean).join(' · ') || d.items?.filter(Boolean).join(' · ') || d.codes?.map(c => c.code).filter(Boolean).join(' · ') || ''
  return t.replace(/\s+/g, ' ').slice(0, 90)
}
</script>

<template>
  <div
    class="grid gap-4"
    :class="draft ? 'grid-cols-1' : 'grid-cols-[240px_minmax(0,1fr)] max-lg:grid-cols-1'"
    data-testid="briefing-builder"
  >
    <aside class="flex min-w-0 flex-col gap-4">
      <EuCard label="AUFBAU-VORLAGE">
        <div class="flex flex-col gap-2 p-3">
          <EuInput
            v-model="layoutKey"
            as="select"
            size="s"
            aria-label="Aufbau-Vorlage"
            data-testid="builder-layout"
            @change="confirmLayout = false"
          >
            <optgroup label="Eingebaut">
              <option
                v-for="k in BUILTIN_LAYOUTS"
                :key="k"
                :value="k"
              >
                {{ BUILTIN_LAYOUT_INFO[k].name }}{{ k === defaultLayout ? ' (Standard)' : '' }}
              </option>
            </optgroup>
            <optgroup
              v-if="layouts.global.length"
              label="Für alle"
            >
              <option
                v-for="l in layouts.global"
                :key="l.name"
                :value="`global:${l.name}`"
              >
                {{ l.name }}{{ `global:${l.name}` === defaultLayout ? ' (Standard)' : '' }}
              </option>
            </optgroup>
            <optgroup
              v-if="layouts.own.length"
              label="Meine"
            >
              <option
                v-for="l in layouts.own"
                :key="l.name"
                :value="`own:${l.name}`"
              >
                {{ l.name }}
              </option>
            </optgroup>
          </EuInput>
          <p
            v-if="BUILTIN_LAYOUT_INFO[layoutKey as keyof typeof BUILTIN_LAYOUT_INFO]"
            class="m-0 text-[12px] text-ink-muted"
          >
            {{ BUILTIN_LAYOUT_INFO[layoutKey as keyof typeof BUILTIN_LAYOUT_INFO].desc }}
          </p>
          <EuNotice
            v-if="confirmLayout"
            variant="warn"
          >
            Ersetzt alle {{ blocks.length }} Bausteine, eingetragene Texte gehen verloren.
          </EuNotice>
          <span class="flex flex-wrap gap-2">
            <EuButton
              size="s"
              :variant="confirmLayout ? 'danger' : 'secondary'"
              data-testid="builder-layout-apply"
              @click="applyLayout"
            >{{ confirmLayout ? 'Ja, ersetzen' : 'Übernehmen' }}</EuButton>
            <EuButton
              v-if="confirmLayout"
              size="s"
              variant="ghost"
              @click="confirmLayout = false"
            >Abbrechen</EuButton>
          </span>
          <EuButton
            v-if="saveName === null"
            size="s"
            variant="ghost"
            class="self-start"
            :disabled="!blocks.length"
            @click="saveName = ''"
          >
            Aufbau als eigene Vorlage sichern
          </EuButton>
          <span
            v-else
            class="flex flex-col gap-2"
          >
            <EuInput
              v-model="saveName"
              size="s"
              maxlength="60"
              placeholder="Name der Vorlage"
              aria-label="Name der eigenen Aufbau-Vorlage"
              @keydown.enter.prevent="saveLayout"
            />
            <span class="m-0 text-[12px] text-ink-muted">Gesichert wird nur der Aufbau, keine Texte.</span>
            <span class="flex gap-2">
              <EuButton
                size="s"
                variant="accent"
                :disabled="!saveName.trim()"
                @click="saveLayout"
              >Sichern</EuButton>
              <EuButton
                size="s"
                variant="ghost"
                @click="saveName = null"
              >Abbrechen</EuButton>
            </span>
          </span>
        </div>
      </EuCard>

      <EuCard
        label="PRÜFLISTE"
        data-testid="builder-issues"
      >
        <ul class="m-0 flex list-none flex-col gap-1.5 p-3 text-[12px]">
          <li
            v-if="!issues.length"
            class="text-accent-text"
          >
            <EuGlyph name="check" /> Alles in Ordnung.
          </li>
          <li
            v-for="(x, i) in issues"
            :key="i"
          >
            <button
              type="button"
              class="flex w-full cursor-pointer items-baseline gap-1.5 border-0 bg-transparent p-0 text-left"
              :class="x.level === 'error' ? 'text-danger-text' : 'text-warn-text'"
              :data-level="x.level"
              @click="jump(x.id)"
            >
              <EuGlyph :name="x.level === 'error' ? 'ban' : 'warning'" />
              <span>{{ x.text }}</span>
            </button>
          </li>
        </ul>
      </EuCard>

      <EuCard label="BIBLIOTHEK">
        <div class="flex flex-col gap-3 p-3">
          <p class="m-0 text-[12px] text-ink-muted">
            Klick fügt den Baustein {{ open ? 'unter dem offenen' : 'am Ende' }} ein. {{ blocks.length }} / {{ BRIEFING_BLOCK_MAX }}
          </p>
          <div
            v-for="g in groups"
            :key="g.key"
            class="flex gap-1"
            :class="draft ? 'flex-row flex-wrap items-center' : 'flex-col'"
          >
            <EuLabel
              as="p"
              class="m-0"
              :class="draft ? 'w-full' : ''"
            >
              {{ g.label.toUpperCase() }}
            </EuLabel>
            <button
              v-for="t in g.types"
              :key="t"
              type="button"
              class="flex cursor-pointer flex-col gap-0.5 rounded-sm border border-line bg-bg px-2.5 py-1.5 text-left text-ink hover:border-accent disabled:cursor-not-allowed disabled:opacity-45"
              :disabled="!canAdd(t)"
              :data-testid="`builder-add-${t}`"
              :title="BLOCK_SPECS[t].once && present.has(t) ? 'Schon im Briefing (nur einmal möglich)' : undefined"
              @click="add(t)"
            >
              <span class="flex items-center gap-1.5 text-[13px] font-semibold">
                <EuGlyph
                  name="plus"
                  class="text-accent-text"
                />{{ BLOCK_SPECS[t].name }}
                <EuChip
                  v-if="BLOCK_SPECS[t].live"
                  size="s"
                  variant="ok"
                >Live</EuChip>
              </span>
              <span
                v-if="!draft"
                class="text-[11px] text-ink-muted"
              >{{ BLOCK_SPECS[t].desc }}</span>
            </button>
          </div>
        </div>
      </EuCard>
    </aside>

    <div class="flex min-w-0 flex-col gap-2">
      <p
        v-if="!blocks.length"
        class="m-0 rounded-md border border-dashed border-line-strong px-4 py-8 text-center text-[13px] text-ink-muted"
      >
        Noch keine Bausteine. Links eine Aufbau-Vorlage übernehmen oder Bausteine aus der Bibliothek einfügen.
      </p>
      <div
        v-for="(b, i) in blocks"
        :key="b.id"
        class="rounded-md border bg-surface-200"
        :class="[
          open === b.id ? 'border-accent' : 'border-line',
          dragOver === i && dragFrom !== i ? 'outline-2 outline-accent' : '',
          b.on ? '' : 'opacity-60',
        ]"
        :data-builder-block="b.id"
        :data-testid="`builder-block-${b.t}`"
        @dragover.prevent="dragOver = i"
        @dragleave="dragOver = dragOver === i ? null : dragOver"
        @drop.prevent="onDrop(i)"
      >
        <div class="flex items-center gap-2 px-2 py-1.5">
          <span
            draggable="true"
            class="flex min-h-9 cursor-grab items-center px-1 text-ink-dim"
            title="Ziehen zum Verschieben"
            aria-hidden="true"
            @dragstart="dragFrom = i"
            @dragend="dragFrom = null; dragOver = null"
          ><EuGlyph name="grip" /></span>
          <button
            type="button"
            class="flex min-w-0 flex-1 cursor-pointer items-baseline gap-2 border-0 bg-transparent p-0 text-left text-ink"
            :aria-expanded="open === b.id"
            @click="toggle(b.id)"
          >
            <strong
              class="shrink-0 text-[13px]"
              :class="b.t === 'abschnitt' ? 'font-display text-[15px] uppercase text-accent-text' : ''"
            >{{ blockTitle(b) }}</strong>
            <span class="truncate text-[12px] text-ink-muted">{{ excerpt(b) }}</span>
          </button>
          <EuChip
            v-if="BLOCK_SPECS[b.t].live"
            size="s"
            variant="ok"
          >
            Live
          </EuChip>
          <EuChip
            v-if="!isBlockVisDefault(b) && blockVisLabel(b, teamName)"
            size="s"
            variant="pending"
            data-testid="builder-vis-chip"
            :title="`Sichtbar: ${blockVisLabel(b, teamName)}`"
          >
            {{ blockVisLabel(b, teamName) }}
          </EuChip>
          <EuChip
            v-if="!b.on"
            size="s"
            variant="dim"
          >
            Ausgeblendet
          </EuChip>
          <EuChip
            v-else-if="b.t !== 'abschnitt' && isBlockEmpty(b)"
            size="s"
            variant="pending"
          >
            Leer
          </EuChip>
          <span class="flex shrink-0 gap-1">
            <EuButton
              size="icon"
              :aria-label="`${blockTitle(b)} nach oben`"
              :disabled="i === 0"
              @click="move(i, -1)"
            ><EuGlyph name="chevron-up" /></EuButton>
            <EuButton
              size="icon"
              :aria-label="`${blockTitle(b)} nach unten`"
              :disabled="i === blocks.length - 1"
              @click="move(i, 1)"
            ><EuGlyph name="chevron-down" /></EuButton>
            <EuButton
              size="icon"
              :aria-label="b.on ? `${blockTitle(b)} ausblenden` : `${blockTitle(b)} einblenden`"
              :aria-pressed="!b.on"
              @click="b.on = !b.on"
            ><EuGlyph :name="b.on ? 'eye' : 'eye-off'" /></EuButton>
            <EuButton
              v-if="!BLOCK_SPECS[b.t].once"
              size="icon"
              :aria-label="`${blockTitle(b)} verdoppeln`"
              :disabled="full"
              @click="duplicate(i)"
            ><EuGlyph name="copy" /></EuButton>
            <EuButton
              size="icon"
              variant="danger"
              :aria-label="`${blockTitle(b)} entfernen`"
              @click="remove(i)"
            ><EuGlyph name="trash" /></EuButton>
          </span>
        </div>
        <div
          v-if="open === b.id"
          class="flex flex-col gap-3 border-t border-line px-3 pb-3"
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
            class="pt-3"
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
      </div>
    </div>
  </div>
</template>
