<script setup lang="ts">
/*
 * Konfiguration › Workflow & Regeln: Stände = Spalten im Board, jeder mit Grundstand („Person sieht“), WIP-Grenze und
 * an/aus; dazu die Regeln der Automatik. Die eingebauten Stände behalten ihren Grundstand, „Im Test“ braucht die
 * Regel „gemergt → Im Test“; löschen lassen sich nur eigene Stände.
 */
import { TICKET_LIMITS } from '@eudef/domain'
import { newCfgId, TICKET_RULE_TEXT, TICKET_RULES, ticketCategory, type TicketConfig, type TicketStage } from '~/utils/tickets'
import type { BoardData } from '~/utils/wish-types'
import { WISH_STATUS_LABEL, WISH_STATUSES, type WishStatus } from '~/utils/wishes'

const props = defineProps<{ data: BoardData }>()
const cfg = defineModel<TicketConfig>({ required: true })

const TH = 'border-b border-line px-3 py-2 text-left font-mono text-[11px] font-normal tracking-[0.12em] whitespace-nowrap text-ink-dim'
const TD = 'border-t border-line px-3 py-2 align-middle'
const CATEGORY = { open: 'offen', active: 'in Arbeit', closed: 'geschlossen' } as const

const fixedBase = (s: TicketStage) => (WISH_STATUSES as readonly string[]).includes(s.id)
const builtIn = (s: TicketStage) => fixedBase(s) || s.id === 'test'
const inUse = (id: string) => cfg.value.workflows.filter(w => w.transitions.some(t => t.to === id || t.from.includes(id)) || w.replyTo === id || w.closeTo === id).length
const inStage = (id: string) => props.data.wishes.filter(w => w.stage === id).length
const baseName = (b: WishStatus) => cfg.value.stages.find(s => s.id === b)?.name ?? WISH_STATUS_LABEL[b]

function move(i: number, dir: -1 | 1) {
  const list = cfg.value.stages
  const j = i + dir
  if (j < 0 || j >= list.length) return
  list.splice(j, 0, ...list.splice(i, 1))
}
function addStage() {
  const list = cfg.value.stages
  if (list.length >= TICKET_LIMITS.stages) return
  // vor die erste geschlossene Spalte, dort gehören Arbeitsstände hin
  const at = list.findIndex(s => ticketCategory(s.base) === 'closed')
  list.splice(at < 0 ? list.length : at, 0, { id: newCfgId('s'), name: 'Neuer Stand', base: 'progress', wip: 0, on: true, wait: false })
}
const confirmDel = ref<string | null>(null)
function remove(id: string) {
  cfg.value.stages = cfg.value.stages.filter(s => s.id !== id)
  // Übergänge dorthin fallen weg, Automatik zeigt nicht mehr darauf
  for (const w of cfg.value.workflows) {
    w.transitions = w.transitions.filter(t => t.to !== id).map(t => ({ ...t, from: t.from.filter(f => f !== id) }))
    if (w.replyTo === id) w.replyTo = ''
    if (w.closeTo === id) w.closeTo = ''
  }
  confirmDel.value = null
}
const canWait = (s: TicketStage) => !fixedBase(s) && ticketCategory(s.base) !== 'closed'
function setWip(s: TicketStage, e: Event) {
  const n = Math.round(Number((e.target as HTMLInputElement).value))
  s.wip = Number.isFinite(n) ? Math.min(99, Math.max(0, n)) : 0
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <div class="grid items-start gap-4 min-[1180px]:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
      <EuCard class="min-w-0">
        <EuCardHead>
          <EuLabel>STÄNDE = BOARD-SPALTEN</EuLabel>
          <EuButton
            size="s"
            :disabled="cfg.stages.length >= TICKET_LIMITS.stages"
            data-testid="ticket-stage-add"
            @click="addStage"
          >
            <EuGlyph name="plus" /> Stand
          </EuButton>
        </EuCardHead>
        <div class="overflow-x-auto">
          <table class="w-full border-collapse text-[13px]">
            <thead>
              <tr>
                <th :class="TH">
                  STAND
                </th>
                <th :class="TH">
                  PERSON SIEHT
                </th>
                <th
                  :class="TH"
                  title="Wartet auf die einreichende Person (Rückfrage)"
                >
                  WARTET AUF PERSON
                </th>
                <th :class="TH">
                  WIP
                </th>
                <th :class="TH">
                  SPALTE
                </th>
                <th :class="TH">
                  <span class="sr-only">Aktionen</span>
                </th>
              </tr>
            </thead>
            <tbody>
              <template
                v-for="(s, i) in cfg.stages"
                :key="s.id"
              >
                <tr
                  data-testid="ticket-stage-row"
                  :data-stage="s.id"
                >
                  <td :class="[TD, 'min-w-[180px]']">
                    <EuInput
                      v-model="s.name"
                      size="s"
                      maxlength="32"
                      class="w-full min-w-0"
                      :aria-label="`Name des Stands ${i + 1}`"
                      data-testid="ticket-stage-name"
                    />
                  </td>
                  <td :class="TD">
                    <EuInput
                      v-model="s.base"
                      as="select"
                      size="s"
                      :disabled="fixedBase(s)"
                      :title="fixedBase(s) ? 'Eingebauter Stand: Grundstand fest' : undefined"
                      :aria-label="`${s.name}: Person sieht`"
                      data-testid="ticket-stage-base"
                    >
                      <option
                        v-for="b in WISH_STATUSES"
                        :key="b"
                        :value="b"
                      >
                        {{ WISH_STATUS_LABEL[b] }}
                      </option>
                    </EuInput>
                    <div class="mt-0.5 text-[11px] whitespace-nowrap text-ink-dim">
                      Ticket ist {{ CATEGORY[ticketCategory(s.base)] }}
                    </div>
                  </td>
                  <td :class="TD">
                    <TicketConfigSwitch
                      v-model="s.wait"
                      :disabled="!canWait(s)"
                      :label="canWait(s) ? `${s.name}: wartet auf die Person` : `${s.name}: Grund- und geschlossene Stände warten nie`"
                      :data-testid="`ticket-stage-wait-${s.id}`"
                    />
                  </td>
                  <td :class="TD">
                    <EuInput
                      :value="s.wip"
                      type="number"
                      min="0"
                      max="99"
                      size="s"
                      class="w-16"
                      title="0 = keine Grenze"
                      :aria-label="`${s.name}: WIP-Grenze (0 = keine)`"
                      @input="setWip(s, $event)"
                    />
                  </td>
                  <td :class="TD">
                    <TicketConfigSwitch
                      v-model="s.on"
                      :label="`${s.name} als Spalte zeigen`"
                    />
                  </td>
                  <td :class="TD">
                    <span class="flex flex-nowrap items-center gap-0.5">
                      <EuButton
                        size="icon"
                        variant="ghost"
                        :disabled="i === 0"
                        :aria-label="`${s.name} nach links`"
                        @click="move(i, -1)"
                      ><EuGlyph name="chevron-up" /></EuButton>
                      <EuButton
                        size="icon"
                        variant="ghost"
                        :disabled="i === cfg.stages.length - 1"
                        :aria-label="`${s.name} nach rechts`"
                        @click="move(i, 1)"
                      ><EuGlyph name="chevron-down" /></EuButton>
                      <EuButton
                        v-if="!builtIn(s)"
                        size="icon"
                        variant="ghost"
                        class="text-danger-text"
                        :aria-label="`${s.name} löschen`"
                        data-testid="ticket-stage-delete"
                        @click="confirmDel = s.id"
                      ><EuGlyph name="trash" /></EuButton>
                      <span
                        v-else
                        class="inline-block min-w-9"
                      />
                    </span>
                  </td>
                </tr>
                <tr v-if="confirmDel === s.id">
                  <td
                    colspan="6"
                    class="border-t border-line px-3 py-2"
                  >
                    <EuNotice variant="warn">
                      <div class="flex flex-wrap items-center gap-2">
                        <span class="min-w-[200px] flex-1">
                          Stand „{{ s.name }}“ löschen? {{ inStage(s.id) }} {{ inStage(s.id) === 1 ? 'Ticket steht' : 'Tickets stehen' }} darin und erscheinen danach unter „{{ baseName(s.base) }}“.<template v-if="inUse(s.id)"> Übergänge dorthin fallen weg.</template>
                        </span>
                        <EuButton
                          size="s"
                          @click="confirmDel = null"
                        >
                          Abbrechen
                        </EuButton>
                        <EuButton
                          size="s"
                          variant="danger"
                          data-testid="ticket-stage-delete-confirm"
                          @click="remove(s.id)"
                        >
                          Wirklich löschen
                        </EuButton>
                      </div>
                    </EuNotice>
                  </td>
                </tr>
              </template>
            </tbody>
          </table>
        </div>
        <div class="border-t border-line px-5 py-3">
          <EuNotice>
            „Person sieht“ bündelt interne Stände: <b class="text-ink">Im Test</b> erscheint beim Mitglied weiter als „In Arbeit“, ein Wechsel
            dorthin schickt deshalb keine zusätzliche Nachricht. <b class="text-ink">Wartet auf Person</b>: dort sieht das Mitglied „Wartet auf deine
            Antwort“, der Wechsel braucht eine Nachricht (die Rückfrage) und Antworten schieben das Ticket weiter (Workflow unten).
          </EuNotice>
        </div>
      </EuCard>

      <EuCard data-testid="ticket-rules">
        <EuCardHead>
          <EuLabel>REGELN (AUTOMATIK)</EuLabel>
        </EuCardHead>
        <div>
          <div
            v-for="r in TICKET_RULES"
            :key="r"
            class="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3 border-t border-line px-5 py-3 first:border-t-0"
          >
            <TicketConfigSwitch
              v-model="cfg.rules[r]"
              :label="`Regel: ${TICKET_RULE_TEXT[r].when}`"
              :data-testid="`ticket-rule-${r}`"
            />
            <div class="text-[13px] leading-[1.45] text-ink-soft">
              <span class="text-ink-dim">Wenn</span> {{ TICKET_RULE_TEXT[r].when }}<br>
              <span class="text-ink-dim">dann</span> {{ TICKET_RULE_TEXT[r].then }}
            </div>
          </div>
        </div>
      </EuCard>
    </div>
    <TicketConfigWorkflows v-model="cfg" />
  </div>
</template>
