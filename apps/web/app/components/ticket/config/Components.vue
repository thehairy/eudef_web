<script setup lang="ts">
/*
 * Konfiguration › Komponenten & Labels: Bereiche des Portals mit Farbe und Standard-Zuständigen (bekommen neue
 * Tickets der Komponente, wenn die Regel an ist) und die Liste der freien Labels mit ihrer Nutzung.
 */
import { TICKET_LIMITS } from '@eudef/domain'
import { cleanLabel, newCfgId, type TicketConfig } from '~/utils/tickets'
import type { BoardData } from '~/utils/wish-types'

const props = defineProps<{ data: BoardData }>()
const cfg = defineModel<TicketConfig>({ required: true })

const TH = 'border-b border-line px-3 py-2 text-left font-mono text-[11px] font-normal tracking-[0.12em] whitespace-nowrap text-ink-dim'
const TD = 'border-t border-line px-3 py-2 align-middle'

const isOpen = (status: string) => status !== 'done' && status !== 'declined'
const openCount = (id: string) => props.data.wishes.filter(w => w.component === id && isOpen(w.status)).length
const allCount = (id: string) => props.data.wishes.filter(w => w.component === id).length
const people = computed(() => props.data.superusers.map(s => ({ value: s.id, label: s.name })))

function addComponent() {
  if (cfg.value.components.length >= TICKET_LIMITS.components) return
  cfg.value.components.push({ id: newCfgId('c'), name: '', color: '#9aa3b2', leads: [], desc: '' })
}
const confirmDel = ref<string | null>(null)
function removeComponent(id: string) {
  cfg.value.components = cfg.value.components.filter(c => c.id !== id)
  confirmDel.value = null
}

/* Labels */
const labelCount = (l: string) => props.data.wishes.filter(w => w.labels.includes(l)).length
const newLabel = ref('')
const labelHint = ref('')
function addLabel() {
  const l = cleanLabel(newLabel.value)
  labelHint.value = ''
  if (!l) return
  if (cfg.value.labels.includes(l)) {
    labelHint.value = `#${l} gibt es schon.`
    return
  }
  if (cfg.value.labels.length >= TICKET_LIMITS.labels) {
    labelHint.value = `Höchstens ${TICKET_LIMITS.labels} Labels.`
    return
  }
  cfg.value.labels.push(l)
  newLabel.value = ''
}
</script>

<template>
  <div class="grid items-start gap-4 min-[1180px]:grid-cols-[minmax(0,1fr)_340px]">
    <EuCard class="min-w-0">
      <EuCardHead>
        <EuLabel>KOMPONENTEN ({{ cfg.components.length }})</EuLabel>
        <EuButton
          size="s"
          variant="primary"
          :disabled="cfg.components.length >= TICKET_LIMITS.components"
          data-testid="ticket-component-add"
          @click="addComponent"
        >
          <EuGlyph name="plus" /> Komponente
        </EuButton>
      </EuCardHead>
      <div class="overflow-x-auto">
        <table class="w-full border-collapse text-[13px]">
          <thead>
            <tr>
              <th :class="TH">
                NAME
              </th>
              <th :class="TH">
                STANDARD-ZUSTÄNDIGE
              </th>
              <th :class="TH">
                OFFEN
              </th>
              <th :class="TH">
                <span class="sr-only">Aktionen</span>
              </th>
            </tr>
          </thead>
          <tbody>
            <template
              v-for="c in cfg.components"
              :key="c.id"
            >
              <tr
                data-testid="ticket-component-row"
                :data-component="c.id"
              >
                <td :class="[TD, 'min-w-[260px]']">
                  <div class="flex items-center gap-2">
                    <label
                      class="relative size-6 shrink-0 cursor-pointer overflow-hidden rounded-xs border border-line-strong"
                      :style="{ background: c.color }"
                      :title="`Farbe ${c.color}`"
                    >
                      <input
                        v-model="c.color"
                        type="color"
                        class="absolute inset-0 size-full cursor-pointer opacity-0"
                        :aria-label="`Farbe für ${c.name || 'neue Komponente'}`"
                      >
                    </label>
                    <EuInput
                      v-model="c.name"
                      size="s"
                      :maxlength="TICKET_LIMITS.name"
                      placeholder="Name"
                      class="min-w-0 flex-1 font-semibold"
                      aria-label="Name der Komponente"
                      data-testid="ticket-component-name"
                    />
                  </div>
                  <EuInput
                    v-model="c.desc"
                    size="s"
                    maxlength="200"
                    placeholder="Beschreibung, z. B. welche Seiten"
                    class="mt-1.5 w-full text-[12px]"
                    :aria-label="`Beschreibung für ${c.name}`"
                  />
                </td>
                <td :class="[TD, 'min-w-[200px]']">
                  <TicketConfigPick
                    v-model="c.leads"
                    :options="people"
                    :max="10"
                    :label="`Standard-Zuständige für ${c.name}`"
                    add="Person"
                    empty="–"
                  />
                </td>
                <td :class="[TD, 'font-mono text-ink-soft']">
                  {{ openCount(c.id) }}
                </td>
                <td :class="TD">
                  <EuButton
                    size="icon"
                    variant="ghost"
                    class="text-danger-text"
                    :aria-label="`${c.name} löschen`"
                    data-testid="ticket-component-delete"
                    @click="confirmDel = c.id"
                  >
                    <EuGlyph name="trash" />
                  </EuButton>
                </td>
              </tr>
              <tr v-if="confirmDel === c.id">
                <td
                  colspan="4"
                  class="border-t border-line px-3 py-2"
                >
                  <EuNotice variant="warn">
                    <div class="flex flex-wrap items-center gap-2">
                      <span class="min-w-[200px] flex-1">
                        Komponente „{{ c.name }}“ löschen? {{ allCount(c.id) }} {{ allCount(c.id) === 1 ? 'Ticket trägt' : 'Tickets tragen' }} sie; die Tickets selbst bleiben unverändert.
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
                        data-testid="ticket-component-delete-confirm"
                        @click="removeComponent(c.id)"
                      >
                        Wirklich löschen
                      </EuButton>
                    </div>
                  </EuNotice>
                </td>
              </tr>
            </template>
            <tr v-if="!cfg.components.length">
              <td
                colspan="4"
                class="px-3 py-4 text-ink-dim"
              >
                Noch keine Komponenten.
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p class="m-0 border-t border-line px-5 py-3 text-[12px] text-ink-dim">
        Standard-Zuständige bekommen neue Tickets ihrer Komponente, wenn die Regel dafür unter „Workflow & Regeln“ an ist.
      </p>
    </EuCard>

    <EuCard data-testid="ticket-labels">
      <EuCardHead>
        <EuLabel>LABELS ({{ cfg.labels.length }})</EuLabel>
      </EuCardHead>
      <div class="flex flex-col gap-3 px-5 py-4">
        <div
          v-if="cfg.labels.length"
          class="flex flex-wrap gap-1.5"
        >
          <span
            v-for="l in cfg.labels"
            :key="l"
            class="inline-flex items-center gap-1.5 rounded-xs border border-line-strong bg-bg py-0.5 pr-1 pl-2 text-[12px] text-ink-soft"
            data-testid="ticket-label"
          >
            #{{ l }}
            <span
              class="font-mono text-[11px] text-ink-dim"
              :title="`${labelCount(l)} Tickets`"
            >{{ labelCount(l) }}</span>
            <button
              type="button"
              class="cursor-pointer border-0 bg-transparent px-1 text-ink-dim hover:text-danger-text"
              :aria-label="`Label ${l} entfernen`"
              @click="cfg.labels = cfg.labels.filter(x => x !== l)"
            >×</button>
          </span>
        </div>
        <p
          v-else
          class="m-0 text-[13px] text-ink-dim"
        >
          Noch keine Labels.
        </p>
        <form
          class="flex gap-2"
          @submit.prevent="addLabel"
        >
          <EuInput
            v-model="newLabel"
            size="s"
            maxlength="40"
            placeholder="neues Label, z. B. barrierefrei"
            class="min-w-0 flex-1"
            aria-label="Neues Label"
            data-testid="ticket-label-input"
          />
          <EuButton
            type="submit"
            size="s"
            :disabled="!cleanLabel(newLabel)"
            data-testid="ticket-label-add"
          >
            Hinzufügen
          </EuButton>
        </form>
        <p
          v-if="labelHint"
          class="m-0 text-[12px] text-warn-text"
        >
          {{ labelHint }}
        </p>
        <p class="m-0 text-[12px] text-ink-dim">
          Labels sind frei: klein, ohne Leerzeichen. Im Ticket lassen sich auch neue direkt anlegen. Entfernen nimmt das Label nur aus der Auswahl; Tickets behalten es.
        </p>
      </div>
    </EuCard>
  </div>
</template>
