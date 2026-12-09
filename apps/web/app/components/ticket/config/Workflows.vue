<script setup lang="ts">
/*
 * Konfiguration › Workflow & Regeln › Workflows (wie Jira): je Art ein Workflow mit benannten Übergängen (von → nach,
 * Nachricht an die Person Pflicht, „mir zuweisen“), optional streng (nur diese Wechsel). Dazu die Automatik des
 * Rückfragen-Flows: Antwort der Person → Stand, Erinnerung und Schließen ohne Antwort. Unten eine Übersicht je Stand,
 * welche Übergänge von dort weggehen.
 */
import {
  defaultWorkflow, newCfgId, stageVariant, TICKET_REPLY_FROM, TICKET_REPLY_FROM_LABEL, ticketCategory, type TicketConfig, type TicketTransition,
  transitionsFrom,
} from '~/utils/tickets'
import { TICKET_LIMITS, WISH_KINDS } from '@eudef/domain'
import { WISH_KIND_LABEL, type WishKind } from '~/utils/wishes'

const cfg = defineModel<TicketConfig>({ required: true })

const TH = 'border-b border-line px-3 py-2 text-left font-mono text-[11px] font-normal tracking-[0.12em] whitespace-nowrap text-ink-dim'
const TD = 'border-t border-line px-3 py-2 align-middle'

const selId = ref(cfg.value.workflows[0]?.id ?? '')
const wf = computed(() => cfg.value.workflows.find(w => w.id === selId.value) ?? cfg.value.workflows[0]!)
watch(() => cfg.value.workflows.map(w => w.id).join(), () => {
  if (!cfg.value.workflows.some(w => w.id === selId.value)) selId.value = cfg.value.workflows[0]?.id ?? ''
})

const stageOpts = computed(() => cfg.value.stages.map(s => ({ value: s.id, label: s.name })))
const stageName = (id: string) => cfg.value.stages.find(s => s.id === id)?.name ?? id
const closedStages = computed(() => cfg.value.stages.filter(s => ticketCategory(s.base) === 'closed'))
const replyStages = computed(() => cfg.value.stages.filter(s => !s.wait && ticketCategory(s.base) !== 'closed'))
const hasWait = computed(() => cfg.value.stages.some(s => s.wait))

/** Art gehört schon einem anderen Workflow */
const ownerOf = (k: WishKind) => cfg.value.workflows.find(w => w.id !== wf.value.id && w.kinds.includes(k)) ?? null
function toggleKind(k: WishKind) {
  const w = wf.value
  if (w.kinds.includes(k)) w.kinds = w.kinds.filter(x => x !== k)
  else {
    // aus dem anderen Workflow herausnehmen (jede Art gehört genau einem)
    for (const o of cfg.value.workflows) if (o.id !== w.id) o.kinds = o.kinds.filter(x => x !== k)
    w.kinds = WISH_KINDS.filter(x => x === k || w.kinds.includes(x))
  }
}

function addWorkflow() {
  if (cfg.value.workflows.length >= TICKET_LIMITS.workflows) return
  const base = defaultWorkflow()
  const known = new Set(cfg.value.stages.map(s => s.id))
  const w = {
    ...base,
    id: newCfgId('w'),
    name: `Workflow ${cfg.value.workflows.length + 1}`,
    kinds: [] as WishKind[],
    transitions: base.transitions.filter(t => known.has(t.to)).map(t => ({ ...t, from: t.from.filter(f => known.has(f)) })),
    replyTo: known.has(base.replyTo) ? base.replyTo : '',
  }
  cfg.value.workflows.push(w)
  selId.value = w.id
}
const confirmDel = ref(false)
function removeWorkflow() {
  if (cfg.value.workflows.length <= 1) return
  cfg.value.workflows = cfg.value.workflows.filter(w => w.id !== wf.value.id)
  confirmDel.value = false
}

function addTransition() {
  const w = wf.value
  if (w.transitions.length >= TICKET_LIMITS.transitions) return
  const to = cfg.value.stages.find(s => s.base === 'progress')?.id ?? cfg.value.stages[0]!.id
  w.transitions.push({ id: newCfgId('t'), name: 'Neuer Übergang', from: [], to, comment: false, assignMe: false })
}
function moveT(i: number, dir: -1 | 1) {
  const list = wf.value.transitions
  const j = i + dir
  if (j < 0 || j >= list.length) return
  list.splice(j, 0, ...list.splice(i, 1))
}
function setTo(t: TicketTransition, e: Event) {
  t.to = (e.target as HTMLSelectElement).value
  t.from = t.from.filter(f => f !== t.to)
}
function setDays(key: 'remindDays' | 'closeDays', e: Event, max: number) {
  const n = Math.round(Number((e.target as HTMLInputElement).value))
  wf.value[key] = Number.isFinite(n) ? Math.min(max, Math.max(0, n)) : 0
}
const waitTarget = (t: TicketTransition) => !!cfg.value.stages.find(s => s.id === t.to)?.wait

/** Übersicht: was geht von welchem Stand weg */
const overview = computed(() => cfg.value.stages.filter(s => s.on).map(s => ({ stage: s, out: transitionsFrom(cfg.value, wf.value, s.id) })))
</script>

<template>
  <EuCard
    class="min-w-0"
    data-testid="ticket-workflows"
  >
    <EuCardHead>
      <EuLabel>WORKFLOWS</EuLabel>
      <EuButton
        size="s"
        :disabled="cfg.workflows.length >= TICKET_LIMITS.workflows"
        data-testid="ticket-workflow-add"
        @click="addWorkflow"
      >
        <EuGlyph name="plus" /> Workflow
      </EuButton>
    </EuCardHead>

    <div class="flex flex-col gap-4 px-5 py-4">
      <div
        v-if="cfg.workflows.length > 1"
        class="inline-flex flex-wrap self-start overflow-hidden rounded-sm border border-line-control"
        role="group"
        aria-label="Workflow wählen"
      >
        <button
          v-for="w in cfg.workflows"
          :key="w.id"
          type="button"
          class="border-r border-line-control px-3 py-1.5 text-[13px] last:border-r-0"
          :class="w.id === wf.id ? 'bg-surface-300 text-ink' : 'text-ink-muted hover:text-ink'"
          :aria-pressed="w.id === wf.id"
          :data-testid="`ticket-workflow-tab-${w.id}`"
          @click="selId = w.id; confirmDel = false"
        >
          {{ w.name || 'ohne Namen' }}
          <span class="font-mono text-[11px] text-ink-dim">{{ w.kinds.map(k => WISH_KIND_LABEL[k]).join(', ') || (w.id === cfg.workflows[0]!.id ? 'Rest' : '–') }}</span>
        </button>
      </div>

      <div class="grid items-end gap-3 min-[900px]:grid-cols-[minmax(0,1fr)_auto_auto]">
        <EuField label="Name">
          <EuInput
            v-model="wf.name"
            size="s"
            maxlength="40"
            data-testid="ticket-workflow-name"
          />
        </EuField>
        <div class="flex flex-col gap-1">
          <EuLabel class="text-ink-muted">
            GILT FÜR
          </EuLabel>
          <span class="flex flex-wrap gap-1.5">
            <label
              v-for="k in WISH_KINDS"
              :key="k"
              class="flex items-center gap-1.5 text-[13px]"
              :title="ownerOf(k) ? `Gehört jetzt zu „${ownerOf(k)!.name}“; Anhaken verschiebt die Art hierher` : undefined"
            >
              <EuCheck
                :checked="wf.kinds.includes(k)"
                :data-testid="`ticket-workflow-kind-${k}`"
                @change="toggleKind(k)"
              />
              {{ WISH_KIND_LABEL[k] }}<span
                v-if="ownerOf(k)"
                class="text-ink-dim"
              > ({{ ownerOf(k)!.name }})</span>
            </label>
          </span>
        </div>
        <label class="flex items-center gap-2 text-[13px] text-ink-soft">
          <TicketConfigSwitch
            v-model="wf.strict"
            label="Nur erlaubte Übergänge"
            data-testid="ticket-workflow-strict"
          />
          Nur erlaubte Übergänge
        </label>
      </div>
      <p class="m-0 text-[12px] text-ink-dim">
        {{ wf.strict
          ? 'Streng: Board, Liste und Schublade lassen nur die Übergänge unten zu. Regeln (z. B. „gemergt → Im Test“) dürfen weiter verschieben.'
          : 'Frei: jeder Stand lässt sich wählen. Die Übergänge erscheinen als Knöpfe in der Schublade, ihre Pflichten (Nachricht, zuweisen) gelten auch beim freien Wechsel.' }}
        Arten ohne eigenen Workflow nutzen „{{ cfg.workflows[0]!.name }}“.
      </p>
    </div>

    <div class="overflow-x-auto border-t border-line">
      <table class="w-full border-collapse text-[13px]">
        <thead>
          <tr>
            <th :class="TH">
              ÜBERGANG (KNOPF)
            </th>
            <th :class="TH">
              VON
            </th>
            <th :class="TH">
              NACH
            </th>
            <th
              :class="TH"
              title="Die Person bekommt eine Nachricht; ohne Text lässt sich nicht speichern"
            >
              NACHRICHT PFLICHT
            </th>
            <th :class="TH">
              MIR ZUWEISEN
            </th>
            <th :class="TH">
              <span class="sr-only">Aktionen</span>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="(t, i) in wf.transitions"
            :key="t.id"
            data-testid="ticket-transition-row"
            :data-transition="t.id"
          >
            <td :class="[TD, 'min-w-[170px]']">
              <EuInput
                v-model="t.name"
                size="s"
                maxlength="40"
                class="w-full min-w-0"
                :aria-label="`Name des Übergangs ${i + 1}`"
                data-testid="ticket-transition-name"
              />
            </td>
            <td :class="[TD, 'min-w-[240px]']">
              <TicketConfigPick
                v-model="t.from"
                :options="stageOpts.filter(o => o.value !== t.to)"
                :label="`${t.name}: von`"
                add="Stand"
                empty="aus jedem Stand"
              />
            </td>
            <td :class="TD">
              <EuInput
                :value="t.to"
                as="select"
                size="s"
                :aria-label="`${t.name}: nach`"
                data-testid="ticket-transition-to"
                @change="setTo(t, $event)"
              >
                <option
                  v-for="o in stageOpts"
                  :key="o.value"
                  :value="o.value"
                >
                  {{ o.label }}
                </option>
              </EuInput>
            </td>
            <td :class="TD">
              <TicketConfigSwitch
                :model-value="t.comment || waitTarget(t)"
                :disabled="waitTarget(t)"
                :label="waitTarget(t) ? `${t.name}: Rückfrage braucht immer eine Nachricht` : `${t.name}: Nachricht an die Person Pflicht`"
                @update:model-value="t.comment = $event"
              />
            </td>
            <td :class="TD">
              <TicketConfigSwitch
                v-model="t.assignMe"
                :label="`${t.name}: wer ihn auslöst, wird zuständig`"
              />
            </td>
            <td :class="TD">
              <span class="flex flex-nowrap items-center gap-0.5">
                <EuButton
                  size="icon"
                  variant="ghost"
                  :disabled="i === 0"
                  :aria-label="`${t.name} nach oben`"
                  @click="moveT(i, -1)"
                ><EuGlyph name="chevron-up" /></EuButton>
                <EuButton
                  size="icon"
                  variant="ghost"
                  :disabled="i === wf.transitions.length - 1"
                  :aria-label="`${t.name} nach unten`"
                  @click="moveT(i, 1)"
                ><EuGlyph name="chevron-down" /></EuButton>
                <EuButton
                  size="icon"
                  variant="ghost"
                  class="text-danger-text"
                  :aria-label="`${t.name} löschen`"
                  data-testid="ticket-transition-delete"
                  @click="wf.transitions.splice(i, 1)"
                ><EuGlyph name="trash" /></EuButton>
              </span>
            </td>
          </tr>
          <tr v-if="!wf.transitions.length">
            <td
              colspan="6"
              class="border-t border-line px-3 py-3 text-ink-dim"
            >
              Noch keine Übergänge{{ wf.strict ? ': im strengen Workflow lässt sich so nichts verschieben.' : '.' }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <div class="border-t border-line px-5 py-3">
      <EuButton
        size="s"
        :disabled="wf.transitions.length >= TICKET_LIMITS.transitions"
        data-testid="ticket-transition-add"
        @click="addTransition"
      >
        <EuGlyph name="plus" /> Übergang
      </EuButton>
    </div>

    <div
      class="grid gap-4 border-t border-line px-5 py-4 min-[1100px]:grid-cols-2"
      data-testid="ticket-workflow-auto"
    >
      <div class="flex flex-col gap-2">
        <EuLabel>RÜCKFRAGEN (AUTOMATIK)</EuLabel>
        <EuNotice
          v-if="!hasWait"
          variant="warn"
        >
          Kein Stand wartet auf die Person. Schalte bei einem Stand „Wartet auf Person“ an (z. B. „Rückfrage“), dann greifen diese Regeln.
        </EuNotice>
        <div class="flex flex-wrap items-center gap-2 text-[13px] text-ink-soft">
          <span class="text-ink-dim">Antwortet die Person</span>
          <EuInput
            v-model="wf.replyFrom"
            as="select"
            size="s"
            class="w-auto"
            aria-label="Antwort der Person: aus welchem Stand"
            data-testid="ticket-workflow-reply-from"
          >
            <option
              v-for="f in TICKET_REPLY_FROM"
              :key="f"
              :value="f"
            >
              {{ TICKET_REPLY_FROM_LABEL[f] }}
            </option>
          </EuInput>
          <span class="text-ink-dim">, wandert das Ticket nach</span>
          <EuInput
            v-model="wf.replyTo"
            as="select"
            size="s"
            class="w-auto"
            aria-label="Antwort der Person: nach Stand"
            data-testid="ticket-workflow-reply-to"
          >
            <option value="">
              (bleibt, wo es ist)
            </option>
            <option
              v-for="s in replyStages"
              :key="s.id"
              :value="s.id"
            >
              {{ s.name }}
            </option>
          </EuInput>
        </div>
        <p class="m-0 text-[12px] text-ink-dim">
          Die Zuständigen bekommen die Antwort als Glocke; ist niemand zuständig, wer zuletzt geantwortet hat.
        </p>
      </div>
      <div class="flex flex-col gap-2">
        <EuLabel>OHNE ANTWORT</EuLabel>
        <div class="flex flex-wrap items-center gap-2 text-[13px] text-ink-soft">
          <span class="text-ink-dim">Erinnerung an die Person nach</span>
          <EuInput
            :value="wf.remindDays"
            type="number"
            min="0"
            max="90"
            size="s"
            class="w-16"
            aria-label="Erinnerung nach Tagen"
            data-testid="ticket-workflow-remind"
            @input="setDays('remindDays', $event, 90)"
          />
          <span class="text-ink-dim">Tagen, Hinweis an die Zuständigen nach der doppelten Zeit</span>
        </div>
        <p
          v-if="!cfg.rules.reminder"
          class="m-0 text-[12px] text-warn-text"
        >
          Die Regel „Erinnerung“ rechts oben ist aus; ohne sie geht keine Erinnerung raus.
        </p>
        <div class="flex flex-wrap items-center gap-2 text-[13px] text-ink-soft">
          <span class="text-ink-dim">Schließen nach</span>
          <EuInput
            :value="wf.closeDays"
            type="number"
            min="0"
            max="365"
            size="s"
            class="w-16"
            aria-label="Schließen nach Tagen (0 = nie)"
            data-testid="ticket-workflow-close-days"
            @input="setDays('closeDays', $event, 365)"
          />
          <span class="text-ink-dim">Tagen (0 = nie) als</span>
          <EuInput
            v-model="wf.closeTo"
            as="select"
            size="s"
            class="w-auto"
            aria-label="Schließen als Stand"
            data-testid="ticket-workflow-close-to"
          >
            <option value="">
              –
            </option>
            <option
              v-for="s in closedStages"
              :key="s.id"
              :value="s.id"
            >
              {{ s.name }}
            </option>
          </EuInput>
        </div>
        <p class="m-0 text-[12px] text-ink-dim">
          Beim Schließen bekommt die Person genau eine Nachricht mit dem Hinweis, dass sie es neu einreichen kann.
        </p>
      </div>
    </div>

    <div class="border-t border-line px-5 py-4">
      <EuLabel class="mb-2 block">
        ÜBERSICHT: WAS GEHT VON WO WEG
      </EuLabel>
      <ul
        class="m-0 flex list-none flex-col gap-1.5 p-0"
        data-testid="ticket-workflow-overview"
      >
        <li
          v-for="row in overview"
          :key="row.stage.id"
          class="grid grid-cols-[150px_minmax(0,1fr)] items-start gap-3 text-[13px]"
        >
          <span>
            <EuChip
              size="s"
              :variant="stageVariant(row.stage)"
            >{{ row.stage.name }}</EuChip>
          </span>
          <span class="flex flex-wrap gap-x-3 gap-y-1 text-ink-soft">
            <span
              v-for="t in row.out"
              :key="t.id"
            >{{ t.name }} <EuGlyph
              name="arrow-right"
              class="text-ink-dim"
            /> {{ stageName(t.to) }}<EuGlyph
              v-if="t.comment || waitTarget(t)"
              name="message"
              class="ml-1 text-ink-dim"
              title="Nachricht an die Person Pflicht"
            /></span>
            <span
              v-if="!row.out.length"
              class="text-ink-dim"
            >{{ wf.strict ? 'nichts (Sackgasse)' : 'keine Knöpfe, frei wählbar' }}</span>
          </span>
        </li>
      </ul>
    </div>

    <div
      v-if="cfg.workflows.length > 1"
      class="flex flex-wrap items-center gap-2 border-t border-line px-5 py-3"
    >
      <EuButton
        v-if="!confirmDel"
        size="s"
        variant="danger"
        data-testid="ticket-workflow-delete"
        @click="confirmDel = true"
      >
        Workflow „{{ wf.name }}“ löschen
      </EuButton>
      <template v-else>
        <span class="text-[13px]">Seine Arten nutzen danach „{{ cfg.workflows.find(w => w.id !== wf.id)!.name }}“.</span>
        <EuButton
          size="s"
          @click="confirmDel = false"
        >
          Abbrechen
        </EuButton>
        <EuButton
          size="s"
          variant="danger"
          @click="removeWorkflow"
        >
          Wirklich löschen
        </EuButton>
      </template>
    </div>
  </EuCard>
</template>
