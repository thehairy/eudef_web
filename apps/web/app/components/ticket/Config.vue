<script setup lang="ts">
/*
 * 09 Tickets › Konfiguration: eigene Felder, Presets, Komponenten und Labels, Stände und Regeln, Vorlagen.
 * Bearbeitet wird eine lokale Kopie; erst „Speichern“ schickt die ganze Konfiguration in einem Aufruf (PUT).
 * Gespeicherte Filter bleiben, wie sie sind (der Server behält die persönlichen Filter der anderen).
 */
import { TICKET_RULES, TICKET_SYS_FIELDS, ticketConfigErrors, WISH_KINDS } from '@eudef/domain'
import { apiError } from '~/utils/format'
import type { TicketConfig } from '~/utils/tickets'
import type { BoardData } from '~/utils/wish-types'

const props = defineProps<{ data: BoardData, myId: number | null }>()
const emit = defineEmits<{ saved: [] }>()
const toast = useToast()

type Tab = 'fields' | 'presets' | 'components' | 'workflow' | 'templates'
const TABS: { key: Tab, label: string }[] = [
  { key: 'fields', label: 'Felder' },
  { key: 'presets', label: 'Presets' },
  { key: 'components', label: 'Komponenten & Labels' },
  { key: 'workflow', label: 'Workflow & Regeln' },
  { key: 'templates', label: 'Vorlagen & Antworten' },
]
const tab = ref<Tab>('fields')

const clone = (c: TicketConfig): TicketConfig => JSON.parse(JSON.stringify(c))
const base = ref<TicketConfig>(clone(props.data.config))
const cfg = ref<TicketConfig>(clone(props.data.config))

/* Vergleich unabhängig von der Reihenfolge der Schlüssel (Dialoge bauen Objekte neu auf) */
function canon(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(canon)
  if (v && typeof v === 'object') return Object.fromEntries(Object.keys(v).sort().map(k => [k, canon((v as Record<string, unknown>)[k])]))
  return v
}
const same = (a: unknown, b: unknown) => JSON.stringify(canon(a)) === JSON.stringify(canon(b))

/** Zahl der Änderungen: je Eintrag neu, weg oder geändert, dazu eine geänderte Reihenfolge je Liste */
function countChanges(now: TicketConfig, was: TicketConfig): number {
  let n = 0
  const list = <T extends { id: string }>(a: T[], b: T[]) => {
    const old = new Map(b.map(x => [x.id, x]))
    for (const x of a) {
      const y = old.get(x.id)
      if (!y || !same(x, y)) n++
    }
    n += b.filter(y => !a.some(x => x.id === y.id)).length
    const keep = a.filter(x => old.has(x.id)).map(x => x.id).join()
    if (keep !== b.filter(y => a.some(x => x.id === y.id)).map(y => y.id).join()) n++
  }
  list(now.fields, was.fields)
  list(now.stages, was.stages)
  list(now.workflows, was.workflows)
  list(now.components, was.components)
  list(now.presets, was.presets)
  list(now.canned, was.canned)
  for (const k of TICKET_SYS_FIELDS) if (!same(now.sys[k], was.sys[k])) n++
  for (const k of TICKET_RULES) if (now.rules[k] !== was.rules[k]) n++
  for (const k of WISH_KINDS) if (now.templates[k] !== was.templates[k]) n++
  n += now.labels.filter(l => !was.labels.includes(l)).length + was.labels.filter(l => !now.labels.includes(l)).length
  return n
}
const changes = computed(() => countChanges(cfg.value, base.value))
const dirty = computed(() => changes.value > 0)

/* Was der Server stillschweigend wegließe (leere Namen) oder ablehnt (ticketConfigErrors): vorher sagen */
const errors = computed(() => {
  const c = cfg.value
  const out = ticketConfigErrors(c)
  if (c.fields.some(f => !f.name.trim())) out.push('Ein Feld hat keinen Namen.')
  if (c.stages.some(s => !s.name.trim())) out.push('Ein Stand hat keinen Namen.')
  for (const w of c.workflows) {
    if (!w.name.trim()) out.push('Ein Workflow hat keinen Namen.')
    else if (w.transitions.some(t => !t.name.trim())) out.push(`Workflow „${w.name}“: ein Übergang ohne Namen.`)
  }
  if (c.components.some(x => !x.name.trim())) out.push('Eine Komponente hat keinen Namen.')
  for (const p of c.presets) {
    if (!p.name.trim()) out.push('Ein Preset hat keinen Namen.')
    else if (p.items.some(i => !i.t.trim())) out.push(`Preset „${p.name}“: ein Punkt ohne Text.`)
  }
  if (c.canned.some(x => !x.name.trim() || !x.text.trim())) out.push('Eine Schnellantwort hat keinen Namen oder Text.')
  return out
})

/* Neu geladene Daten übernehmen, solange hier nichts offen ist */
watch(() => props.data.config, (c) => {
  if (dirty.value) return
  base.value = clone(c)
  cfg.value = clone(c)
})

function discard() {
  cfg.value = clone(base.value)
}

const busy = ref(false)
async function save() {
  if (errors.value.length || busy.value) return
  busy.value = true
  try {
    const r = await $fetch<TicketConfig>('/api/admin/tickets/config', { method: 'PUT', body: cfg.value })
    base.value = clone(r)
    cfg.value = clone(r)
    toast.add({ title: 'Konfiguration gespeichert. Board, Schublade und Formular nutzen sie ab jetzt.', color: 'success' })
    emit('saved')
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = false
  }
}
</script>

<template>
  <div
    class="flex flex-col gap-4"
    data-testid="ticket-config"
  >
    <div class="flex flex-wrap items-center gap-x-3 gap-y-2">
      <div
        class="inline-flex flex-wrap overflow-hidden rounded-sm border border-line-control"
        role="group"
        aria-label="Bereich der Konfiguration"
      >
        <button
          v-for="t in TABS"
          :key="t.key"
          type="button"
          class="min-h-9 cursor-pointer px-3 text-[13px] font-semibold"
          :class="tab === t.key ? 'bg-surface-300 text-ink' : 'text-ink-muted hover:text-ink'"
          :aria-pressed="tab === t.key"
          :data-testid="`ticket-config-tab-${t.key}`"
          @click="tab = t.key"
        >
          {{ t.label }}
        </button>
      </div>
      <span class="text-[12px] text-ink-dim">Nach dem Speichern gilt es sofort für Board, Schublade und das Formular „Feedback & Wünsche“.</span>
    </div>

    <TicketConfigFields
      v-if="tab === 'fields'"
      v-model="cfg"
      :data="data"
    />
    <TicketConfigPresets
      v-else-if="tab === 'presets'"
      v-model="cfg"
      :data="data"
    />
    <TicketConfigComponents
      v-else-if="tab === 'components'"
      v-model="cfg"
      :data="data"
    />
    <TicketConfigWorkflow
      v-else-if="tab === 'workflow'"
      v-model="cfg"
      :data="data"
    />
    <TicketConfigTemplates
      v-else
      v-model="cfg"
    />

    <div
      v-if="dirty"
      class="sticky bottom-0 z-20 flex flex-col gap-2 rounded-md border border-accent bg-surface-100 px-4 py-3"
      data-testid="ticket-config-bar"
    >
      <ul
        v-if="errors.length"
        class="m-0 flex list-none flex-col gap-0.5 p-0 text-[13px] text-warn-text"
        data-testid="ticket-config-errors"
      >
        <li
          v-for="e in errors"
          :key="e"
        >
          {{ e }}
        </li>
      </ul>
      <div class="flex flex-wrap items-center gap-2">
        <span
          class="flex-1 text-[13px] font-semibold"
          data-testid="ticket-config-changes"
        >{{ changes }} {{ changes === 1 ? 'ungespeicherte Änderung' : 'ungespeicherte Änderungen' }}</span>
        <EuButton
          size="s"
          :disabled="busy"
          data-testid="ticket-config-discard"
          @click="discard"
        >
          Verwerfen
        </EuButton>
        <EuButton
          size="s"
          variant="primary"
          :disabled="busy || errors.length > 0"
          data-testid="ticket-config-save"
          @click="save"
        >
          {{ busy ? 'Speichert …' : 'Speichern' }}
        </EuButton>
      </div>
    </div>
  </div>
</template>
