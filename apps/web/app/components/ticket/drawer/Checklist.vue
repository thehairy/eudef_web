<script setup lang="ts">
/*
 * Schublade › Checkliste: Unteraufgaben von Hand und Punkte aus Presets (Konfiguration › Presets).
 * Ein Preset ergänzt nur fehlende Punkte (gleicher Text = doppelt) und setzt ggf. Priorität, Labels und Fälligkeit.
 * Pflichtpunkte sperren nichts; beim Wechsel nach „Im Test“/„Umgesetzt“ fragt die Schublade nur nach.
 */
import { applyPreset, newCheckId, presetsFor, type TicketDraft } from '~/utils/tickets'
import type { BoardData } from '~/utils/wish-types'
import { WISH_KIND_PREFIX } from '~/utils/wishes'

const draft = defineModel<TicketDraft>('draft', { required: true })
const props = defineProps<{ data: BoardData }>()
const toast = useToast()

const items = computed(() => draft.value.checklist)
const done = computed(() => items.value.filter(x => x.d).length)
const openReq = computed(() => items.value.filter(x => x.req && !x.d).length)
const sources = computed(() => [...new Set(items.value.map(x => x.preset).filter(Boolean))])

const fitting = computed(() => presetsFor(props.data.config, draft.value.kind, draft.value.component))
const others = computed(() => props.data.config.presets.filter(p => !fitting.value.includes(p)))
function onPreset(e: Event) {
  const el = e.target as HTMLSelectElement
  const p = props.data.config.presets.find(x => x.id === el.value)
  el.value = ''
  if (!p) return
  const n = applyPreset(draft.value, p)
  toast.add({ title: n ? `Preset „${p.name}“: ${n} ${n === 1 ? 'Punkt' : 'Punkte'} ergänzt` : `Preset „${p.name}“: alle Punkte sind schon da`, color: n ? 'success' : 'neutral' })
}

const text = ref('')
function add() {
  const t = text.value.trim().slice(0, 200)
  text.value = ''
  if (!t) return
  draft.value.checklist = [...items.value, { id: newCheckId(), t, d: false, req: false, after: false, link: '', preset: '' }]
}
function toggle(id: string) {
  draft.value.checklist = items.value.map(x => (x.id === id ? { ...x, d: !x.d } : x))
}
function remove(id: string) {
  draft.value.checklist = items.value.filter(x => x.id !== id)
}
</script>

<template>
  <section
    class="flex flex-col gap-2"
    data-testid="ticket-checklist"
  >
    <div class="flex flex-wrap items-center gap-2">
      <EuLabel>CHECKLISTE</EuLabel>
      <span
        v-for="s in sources"
        :key="s"
        class="font-mono text-[11px] text-ink-dim"
      >· {{ s }}</span>
      <span class="flex-1" />
      <span
        v-if="openReq"
        class="text-[11px] text-gold-text"
        data-testid="ticket-checklist-required"
      >{{ openReq }} Pflicht offen</span>
      <span
        v-if="items.length"
        class="font-mono text-[11px] text-ink-dim"
      >{{ done }}/{{ items.length }}</span>
    </div>
    <EuProgress
      v-if="items.length"
      :percent="Math.round(done / items.length * 100)"
    />
    <ul
      v-if="items.length"
      class="m-0 flex list-none flex-col gap-1 p-0"
    >
      <li
        v-for="x in items"
        :key="x.id"
        class="flex items-center gap-2 rounded-sm border border-line bg-bg px-2.5 py-1.5 text-[13px]"
        data-testid="ticket-check-item"
      >
        <EuCheck
          class="size-4"
          :checked="x.d"
          :aria-label="x.t"
          @change="toggle(x.id)"
        />
        <span
          class="min-w-0 flex-1"
          :class="x.d && 'text-ink-dim line-through'"
        >{{ x.t }}</span>
        <EuChip
          v-if="x.req"
          size="s"
          variant="gold"
        >
          PFLICHT
        </EuChip>
        <EuChip
          v-if="x.after"
          size="s"
          variant="dim"
        >
          NACH DEPLOY
        </EuChip>
        <NuxtLink
          v-if="x.link"
          :to="x.link"
          target="_blank"
          class="font-mono text-[11px] text-accent-text"
          :title="`öffnet ${x.link}`"
        >↗ {{ x.link.replace(/^\/entwickler\/?/, '') || 'Entwickler' }}</NuxtLink>
        <button
          type="button"
          class="grid size-6 place-items-center rounded-sm text-ink-dim hover:bg-surface-300 hover:text-ink"
          :aria-label="`${x.t} entfernen`"
          @click="remove(x.id)"
        >
          <EuGlyph name="x" />
        </button>
      </li>
    </ul>
    <p
      v-else
      class="m-0 text-[12px] text-ink-dim"
    >
      Noch keine Punkte. Gut für Schritte eines größeren Tickets oder als Preset (z. B. Bugfix, Migration).
    </p>
    <div class="flex flex-wrap items-center gap-2">
      <EuInput
        v-model="text"
        size="s"
        class="min-w-0 flex-1"
        maxlength="200"
        placeholder="+ Unteraufgabe, Enter"
        aria-label="Unteraufgabe hinzufügen"
        data-testid="ticket-check-add"
        @keydown.enter.prevent="add"
      />
      <select
        v-if="data.config.presets.length"
        class="box-border min-h-8.5 max-w-full min-w-0 rounded-md border border-line-control bg-bg px-2 text-[13px] text-ink-soft [color-scheme:dark]"
        aria-label="Preset anwenden"
        data-testid="ticket-preset-apply"
        @change="onPreset"
      >
        <option value="">
          + Preset
        </option>
        <optgroup
          v-if="fitting.length"
          label="Passend"
        >
          <option
            v-for="p in fitting"
            :key="p.id"
            :value="p.id"
          >
            {{ p.name }} ({{ p.items.length }})
          </option>
        </optgroup>
        <optgroup
          v-if="others.length"
          label="Alle Presets"
        >
          <option
            v-for="p in others"
            :key="p.id"
            :value="p.id"
          >
            {{ p.name }} · {{ p.kinds.map(k => WISH_KIND_PREFIX[k]).join(' ') }}
          </option>
        </optgroup>
      </select>
    </div>
  </section>
</template>
