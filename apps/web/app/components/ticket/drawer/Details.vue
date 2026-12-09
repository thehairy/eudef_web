<script setup lang="ts">
/*
 * Schublade › rechte Spalte: Stand mit Schnellwechsel, Details (Zuständig, Art, Priorität, Komponente, Labels, Epic,
 * Release, Fälligkeit, Schätzung, Beobachter) und die eigenen Felder der Art. Alles landet im Entwurf; gespeichert
 * wird erst mit „Speichern“. Ausgeschaltete Standardfelder (Konfiguration › Felder) fehlen hier.
 * Auge = die einreichende Person sieht den Wert (Hinweis in ihrer Nachricht).
 */
import type { TicketSysField } from '@eudef/domain'
import { fmtWhen } from '~/utils/format'
import {
  allowedTargets, cleanLabel, fieldsForKind, stageVariant, TICKET_VISIBILITY_LABEL, type TicketDraft, ticketStage, ticketUpdatedAt, transitionsFrom,
  type TicketTransition, workflowFor,
} from '~/utils/tickets'
import type { BoardData, BoardWish } from '~/utils/wish-types'
import { WISH_KIND_OPTIONS, WISH_KIND_PREFIX, WISH_PRIORITIES, WISH_PRIORITY_LABEL } from '~/utils/wishes'

const draft = defineModel<TicketDraft>('draft', { required: true })
const props = defineProps<{ data: BoardData, wish: BoardWish, myId: number | null }>()
const emit = defineEmits<{ config: [] }>()
const toast = useToast()

const cfg = computed(() => props.data.config)
const sysOn = (k: TicketSysField) => cfg.value.sys[k]?.on !== false
const sees = (k: TicketSysField) => cfg.value.sys[k]?.member !== 'none' && cfg.value.sys[k]?.member !== undefined
const people = computed(() => [...props.data.superusers, ...props.wish.assignees.filter(a => !props.data.superusers.some(s => s.id === a.id))])

/* Stand: Workflow der Art; Übergänge gehen vom gespeicherten Stand aus */
const workflow = computed(() => workflowFor(cfg.value, draft.value.kind))
const savedStage = computed(() => ticketStage(cfg.value, props.wish).id)
const allowed = computed(() => allowedTargets(cfg.value, workflow.value, savedStage.value))
const stages = computed(() => cfg.value.stages.filter(s => (s.on && allowed.value.includes(s.id)) || s.id === draft.value.stage || s.id === savedStage.value))
const curStage = computed(() => cfg.value.stages.find(s => s.id === draft.value.stage) ?? stages.value[0]!)
/** Übergänge als Knöpfe (wie Jira) */
const transitions = computed(() => transitionsFrom(cfg.value, workflow.value, savedStage.value))
const stageName = (id: string) => cfg.value.stages.find(s => s.id === id)?.name ?? id
function useTransition(t: TicketTransition) {
  if (draft.value.transition === t.id) {
    draft.value.transition = null
    draft.value.stage = savedStage.value
    return
  }
  draft.value.stage = t.to
  draft.value.transition = t.id
  if (t.assignMe && props.myId && !draft.value.assigneeIds.includes(props.myId)) draft.value.assigneeIds = [...draft.value.assigneeIds, props.myId]
  if (t.comment || cfg.value.stages.find(s => s.id === t.to)?.wait) draft.value.internal = false
}
const stageSel = computed({
  get: () => draft.value.stage,
  set: (v: string) => {
    draft.value.stage = v
    draft.value.transition = null
  },
})

/* Komponente: Regel „Standard-Zuständige“ trägt sofort sichtbar ein */
const component = computed({
  get: () => draft.value.component ?? '',
  set: (v: string) => {
    draft.value.component = v || null
    const c = cfg.value.components.find(x => x.id === v)
    if (c && cfg.value.rules.component_leads && !draft.value.assigneeIds.length) {
      const leads = c.leads.filter(id => props.data.superusers.some(s => s.id === id))
      if (leads.length) {
        draft.value.assigneeIds = leads
        toast.add({ title: `Regel: Standard-Zuständige von „${c.name}“ eingetragen`, color: 'neutral' })
      }
    }
  },
})
const epic = computed({
  get: () => draft.value.epicId ?? '',
  set: (v: string | number) => { draft.value.epicId = v === '' ? null : Number(v) },
})
const release = computed({
  get: () => draft.value.releaseId ?? '',
  set: (v: string | number) => { draft.value.releaseId = v === '' ? null : Number(v) },
})
const releases = computed(() => props.data.releases.filter(r => r.state !== 'live' || r.id === draft.value.releaseId))
const due = computed({
  get: () => draft.value.dueOn ?? '',
  set: (v: string | number) => { draft.value.dueOn = v ? String(v) : null },
})
const points = computed({
  get: () => draft.value.points ?? '',
  set: (v: string | number) => {
    const n = Number(v)
    draft.value.points = v === '' || !Number.isFinite(n) ? null : Math.max(0, Math.min(999, Math.round(n)))
  },
})

/* Labels */
const labelText = ref('')
function addLabel() {
  const l = cleanLabel(labelText.value)
  labelText.value = ''
  if (l && !draft.value.labels.includes(l)) draft.value.labels = [...draft.value.labels, l]
}
function removeLabel(l: string) {
  draft.value.labels = draft.value.labels.filter(x => x !== l)
}

const fields = computed(() => fieldsForKind(cfg.value, draft.value.kind))
const kindChanged = computed(() => draft.value.kind !== props.wish.kind)
</script>

<template>
  <div
    class="flex flex-col gap-4"
    data-testid="ticket-details"
  >
    <div class="flex flex-col gap-2">
      <EuInput
        v-model="stageSel"
        as="select"
        aria-label="Stand"
        class="font-semibold"
        data-testid="wish-status"
      >
        <option
          v-for="s in stages"
          :key="s.id"
          :value="s.id"
        >
          {{ s.name }}
        </option>
      </EuInput>
      <div
        v-if="transitions.length"
        class="flex flex-wrap gap-1.5"
        data-testid="ticket-transitions"
      >
        <EuButton
          v-for="t in transitions"
          :key="t.id"
          size="s"
          :variant="draft.transition === t.id ? 'primary' : 'secondary'"
          :aria-pressed="draft.transition === t.id"
          :title="`→ ${stageName(t.to)}${t.comment ? ' · Nachricht an die Person Pflicht' : ''}${t.assignMe ? ' · du wirst zuständig' : ''}`"
          :data-testid="`ticket-transition-${t.id}`"
          @click="useTransition(t)"
        >
          <EuGlyph name="arrow-right" /> {{ t.name }}
        </EuButton>
      </div>
      <p class="m-0 flex items-center gap-1.5 text-[12px] text-ink-dim">
        <EuChip
          size="s"
          :variant="stageVariant(curStage)"
        >
          {{ curStage.name }}
        </EuChip>
        <span v-if="wish.by">{{ wish.by }} sieht: {{ curStage.wait ? 'Wartet auf deine Antwort' : { new: 'Neu', planned: 'Eingeplant', progress: 'In Arbeit', done: 'Umgesetzt', declined: 'Abgelehnt' }[curStage.base] }}</span>
      </p>
      <p
        v-if="workflow.strict || cfg.workflows.length > 1"
        class="m-0 text-[11px] text-ink-dim"
      >
        Workflow „{{ workflow.name }}“{{ workflow.strict ? ' · nur erlaubte Übergänge' : '' }}
      </p>
    </div>

    <section class="overflow-hidden rounded-md border border-line">
      <div class="border-b border-line bg-surface-200 px-3 py-2">
        <EuLabel>DETAILS</EuLabel>
      </div>
      <dl class="m-0 flex flex-col divide-y divide-line">
        <div class="ticket-row">
          <dt>Zuständig</dt>
          <dd>
            <WishAssignees
              v-model="draft.assigneeIds"
              :superusers="people"
              :my-id="myId"
              testid="wish-assignees"
            />
          </dd>
        </div>
        <div class="ticket-row">
          <dt>Eingereicht</dt>
          <dd class="text-[13px] text-ink-soft">
            {{ wish.by ?? 'Gelöschtes Mitglied' }}
          </dd>
        </div>
        <div class="ticket-row">
          <dt>Art</dt>
          <dd class="flex flex-col gap-1">
            <EuInput
              v-model="draft.kind"
              as="select"
              size="s"
              aria-label="Art"
              data-testid="wish-kind"
            >
              <option
                v-for="k in WISH_KIND_OPTIONS"
                :key="k.key"
                :value="k.key"
              >
                {{ WISH_KIND_PREFIX[k.key] }} · {{ k.label }}
              </option>
            </EuInput>
            <span
              v-if="kindChanged"
              class="text-[11px] text-gold-text"
            >Umstufen gibt eine neue Nummer, {{ wish.key }} leitet weiter.</span>
          </dd>
        </div>
        <div class="ticket-row">
          <dt>Priorität</dt>
          <dd>
            <EuInput
              v-model="draft.priority"
              as="select"
              size="s"
              aria-label="Priorität"
              data-testid="wish-priority"
            >
              <option
                v-for="p in [...WISH_PRIORITIES].reverse()"
                :key="p"
                :value="p"
              >
                {{ WISH_PRIORITY_LABEL[p] }}
              </option>
            </EuInput>
          </dd>
        </div>
        <div
          v-if="sysOn('component')"
          class="ticket-row"
        >
          <dt>
            Komponente<EuGlyph
              v-if="sees('component')"
              name="eye"
              class="ml-1 text-accent-text"
              :title="TICKET_VISIBILITY_LABEL[cfg.sys.component.member]"
            />
          </dt>
          <dd>
            <EuInput
              v-model="component"
              as="select"
              size="s"
              aria-label="Komponente"
              data-testid="ticket-component"
            >
              <option value="">
                keine
              </option>
              <option
                v-for="c in cfg.components"
                :key="c.id"
                :value="c.id"
              >
                {{ c.name }}
              </option>
            </EuInput>
          </dd>
        </div>
        <div
          v-if="sysOn('labels')"
          class="ticket-row"
        >
          <dt>Labels</dt>
          <dd
            class="flex flex-wrap items-center gap-1"
            data-testid="ticket-labels"
          >
            <span
              v-for="l in draft.labels"
              :key="l"
              class="inline-flex items-center gap-0.5 rounded-xs border border-line-strong px-1.5 font-mono text-[11px] text-ink-soft"
            >#{{ l }}<button
              type="button"
              class="text-ink-dim hover:text-ink"
              :aria-label="`Label ${l} entfernen`"
              @click="removeLabel(l)"
            ><EuGlyph name="x" /></button></span>
            <input
              v-model="labelText"
              list="ticket-label-list"
              class="box-border min-h-7 w-28 rounded-sm border border-line-control bg-bg px-1.5 text-[12px] text-ink [color-scheme:dark]"
              placeholder="+ Label"
              aria-label="Label hinzufügen"
              data-testid="ticket-label-add"
              @keydown.enter.prevent="addLabel"
              @change="addLabel"
            >
            <datalist id="ticket-label-list">
              <option
                v-for="l in cfg.labels.filter(x => !draft.labels.includes(x))"
                :key="l"
                :value="l"
              />
            </datalist>
          </dd>
        </div>
        <div
          v-if="sysOn('epic')"
          class="ticket-row"
        >
          <dt>Epic</dt>
          <dd>
            <EuInput
              v-model="epic"
              as="select"
              size="s"
              aria-label="Epic"
              data-testid="ticket-epic"
            >
              <option value="">
                keins
              </option>
              <option
                v-for="e in data.epics.filter(x => !x.closed || x.id === draft.epicId)"
                :key="e.id"
                :value="e.id"
              >
                {{ e.key }} · {{ e.title }}
              </option>
            </EuInput>
          </dd>
        </div>
        <div
          v-if="sysOn('release')"
          class="ticket-row"
        >
          <dt>
            Release<EuGlyph
              v-if="sees('release')"
              name="eye"
              class="ml-1 text-accent-text"
              :title="TICKET_VISIBILITY_LABEL[cfg.sys.release.member]"
            />
          </dt>
          <dd>
            <EuInput
              v-model="release"
              as="select"
              size="s"
              aria-label="Release"
              data-testid="ticket-release-pick"
            >
              <option value="">
                keins (Backlog)
              </option>
              <option
                v-for="r in releases"
                :key="r.id"
                :value="r.id"
              >
                {{ r.name }}{{ r.state === 'live' ? ' (live)' : '' }}
              </option>
            </EuInput>
          </dd>
        </div>
        <div
          v-if="sysOn('due')"
          class="ticket-row"
        >
          <dt>Fällig</dt>
          <dd>
            <EuInput
              v-model="due"
              size="s"
              type="date"
              aria-label="Fällig am"
              data-testid="ticket-due"
            />
          </dd>
        </div>
        <div
          v-if="sysOn('points')"
          class="ticket-row"
        >
          <dt>Schätzung</dt>
          <dd>
            <EuInput
              v-model="points"
              size="s"
              type="number"
              min="0"
              max="999"
              class="w-24"
              aria-label="Punkte"
              data-testid="ticket-points"
            />
          </dd>
        </div>
        <div
          v-if="sysOn('watchers')"
          class="ticket-row"
        >
          <dt>Beobachter</dt>
          <dd>
            <WishAssignees
              v-model="draft.watcherIds"
              :superusers="data.superusers"
              :my-id="myId"
              self-label="Ich beobachte"
              add-label="Beobachter hinzufügen"
              inner="watch"
              testid="ticket-watchers"
            />
          </dd>
        </div>
      </dl>
    </section>

    <section
      v-if="fields.length"
      class="overflow-hidden rounded-md border border-line"
      data-testid="ticket-fields"
    >
      <div class="flex items-center border-b border-line bg-surface-200 px-3 py-2">
        <EuLabel class="flex-1">
          WEITERE FELDER
        </EuLabel>
        <button
          type="button"
          class="text-[12px] text-accent-text hover:underline"
          @click="emit('config')"
        >
          anpassen
        </button>
      </div>
      <dl class="m-0 flex flex-col divide-y divide-line">
        <div
          v-for="f in fields"
          :key="f.id"
          class="ticket-row"
          :data-testid="`ticket-field-${f.id}`"
        >
          <dt :title="f.help || undefined">
            {{ f.name }}{{ f.required ? ' *' : '' }}<EuGlyph
              v-if="f.member !== 'none'"
              name="eye"
              class="ml-1 text-accent-text"
              :title="TICKET_VISIBILITY_LABEL[f.member]"
            />
          </dt>
          <dd>
            <TicketFieldInput
              v-model="draft.fields[f.id]"
              :field="f"
              :superusers="data.superusers"
            />
          </dd>
        </div>
      </dl>
    </section>

    <p class="m-0 font-mono text-[11px] leading-relaxed text-ink-dim">
      Erstellt {{ fmtWhen(wish.createdAt) }}<br>
      Aktualisiert {{ fmtWhen(ticketUpdatedAt(wish)) }}<template v-if="wish.statusChangedAt && (wish.status === 'done' || wish.status === 'declined')">
        <br>Geschlossen {{ fmtWhen(wish.statusChangedAt) }}
      </template>
    </p>
  </div>
</template>

<style scoped>
.ticket-row {
  display: grid;
  grid-template-columns: 96px minmax(0, 1fr);
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
}
.ticket-row > dt {
  font-size: 12px;
  color: var(--ink-muted);
}
.ticket-row > dd {
  margin: 0;
  min-width: 0;
}
</style>
