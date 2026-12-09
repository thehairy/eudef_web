<script setup lang="ts">
/*
 * Konfiguration › Felder: eigene Felder je Art (Typ, Pflicht, Sichtbarkeit für die Person), Standardfelder an/aus
 * und rechts eine Vorschau, was das Mitglied beim Einreichen ausfüllt und was die Schublade unter „Weitere Felder“ zeigt.
 */
import { TICKET_LIMITS, WISH_KINDS } from '@eudef/domain'
import {
  fieldsForKind, TICKET_FIELD_TYPE_LABEL, TICKET_SYS_FIELDS, TICKET_SYS_LABEL, TICKET_SYS_MEMBER, TICKET_VISIBILITIES, TICKET_VISIBILITY_LABEL,
  type TicketConfig, type TicketField, type TicketSysField, type TicketVisibility,
} from '~/utils/tickets'
import type { BoardData } from '~/utils/wish-types'
import { WISH_KIND_LABEL, WISH_KIND_PREFIX, type WishKind, wishKeyClass } from '~/utils/wishes'

const props = defineProps<{ data: BoardData }>()
const cfg = defineModel<TicketConfig>({ required: true })

const TH = 'border-b border-line px-3 py-2 text-left font-mono text-[11px] font-normal tracking-[0.12em] whitespace-nowrap text-ink-dim'
const TD = 'border-t border-line px-3 py-2 align-middle'

const usedBy = (id: string) => props.data.wishes.filter(w => w.fields[id] != null).length
const visibilitiesFor = (f: TicketField): readonly TicketVisibility[] => TICKET_VISIBILITIES.filter(v => f.type !== 'person' || v !== 'edit')
const sysVisibilities = (k: TicketSysField) => TICKET_SYS_MEMBER[k] ?? null

function move(i: number, dir: -1 | 1) {
  const list = cfg.value.fields
  const j = i + dir
  if (j < 0 || j >= list.length) return
  list.splice(j, 0, ...list.splice(i, 1))
}

/* Dialog: null = zu, 'new' = anlegen, sonst Kennung des Felds */
const dialog = ref<string | null>(null)
const editing = computed(() => (dialog.value && dialog.value !== 'new' ? cfg.value.fields.find(f => f.id === dialog.value) ?? null : null))
function onSave(f: TicketField) {
  const i = cfg.value.fields.findIndex(x => x.id === f.id)
  if (i >= 0) cfg.value.fields[i] = f
  else cfg.value.fields.push(f)
  dialog.value = null
}

const confirmDel = ref<string | null>(null)
function remove(id: string) {
  cfg.value.fields = cfg.value.fields.filter(f => f.id !== id)
  confirmDel.value = null
}

/* Vorschau */
const prevKind = ref<WishKind>('bug')
const prevFields = computed(() => fieldsForKind(cfg.value, prevKind.value))
const memberFields = computed(() => prevFields.value.filter(f => f.member === 'edit'))
const askComponent = computed(() => cfg.value.sys.component.on && cfg.value.sys.component.member === 'edit')
const eyeText = (f: TicketField) => (f.member === 'none' ? 'intern' : TICKET_VISIBILITY_LABEL[f.member])
const inputType = (f: TicketField) => (f.type === 'number' ? 'number' : f.type === 'date' ? 'date' : f.type === 'link' ? 'url' : 'text')
</script>

<template>
  <div class="grid items-start gap-4 min-[1180px]:grid-cols-[minmax(0,1fr)_340px]">
    <div class="flex min-w-0 flex-col gap-4">
      <EuCard>
        <EuCardHead>
          <EuLabel>EIGENE FELDER ({{ cfg.fields.length }})</EuLabel>
          <EuButton
            size="s"
            variant="primary"
            :disabled="cfg.fields.length >= TICKET_LIMITS.fields"
            data-testid="ticket-field-add"
            @click="dialog = 'new'"
          >
            <EuGlyph name="plus" /> Feld anlegen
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
                  TYP
                </th>
                <th :class="TH">
                  ARTEN
                </th>
                <th :class="TH">
                  PFLICHT
                </th>
                <th :class="TH">
                  SICHTBARKEIT
                </th>
                <th :class="TH">
                  <span class="sr-only">Aktionen</span>
                </th>
              </tr>
            </thead>
            <tbody>
              <template
                v-for="(f, i) in cfg.fields"
                :key="f.id"
              >
                <tr
                  data-testid="ticket-field-row"
                  :data-field="f.id"
                >
                  <td :class="[TD, 'min-w-[220px]']">
                    <b class="text-ink">{{ f.name || '(ohne Namen)' }}</b>
                    <div
                      v-if="f.help"
                      class="text-[12px] text-ink-muted"
                    >
                      {{ f.help }}
                    </div>
                    <div
                      v-if="f.options.length"
                      class="font-mono text-[11px] text-ink-dim"
                    >
                      {{ f.options.join(' · ') }}
                    </div>
                  </td>
                  <td :class="[TD, 'whitespace-nowrap text-ink-soft']">
                    {{ TICKET_FIELD_TYPE_LABEL[f.type] }}
                  </td>
                  <td :class="[TD, 'whitespace-nowrap']">
                    <TicketConfigKinds
                      v-model="f.kinds"
                      :label="`Arten für ${f.name}`"
                    />
                  </td>
                  <td :class="TD">
                    <TicketConfigSwitch
                      v-model="f.required"
                      :label="`${f.name}: Pflicht`"
                    />
                  </td>
                  <td :class="TD">
                    <EuInput
                      v-model="f.member"
                      as="select"
                      size="s"
                      :aria-label="`${f.name}: Sichtbarkeit`"
                    >
                      <option
                        v-for="v in visibilitiesFor(f)"
                        :key="v"
                        :value="v"
                      >
                        {{ TICKET_VISIBILITY_LABEL[v] }}
                      </option>
                    </EuInput>
                  </td>
                  <td :class="TD">
                    <span class="flex flex-nowrap items-center gap-0.5">
                      <EuButton
                        size="icon"
                        variant="ghost"
                        :disabled="i === 0"
                        :aria-label="`${f.name} nach oben`"
                        @click="move(i, -1)"
                      ><EuGlyph name="chevron-up" /></EuButton>
                      <EuButton
                        size="icon"
                        variant="ghost"
                        :disabled="i === cfg.fields.length - 1"
                        :aria-label="`${f.name} nach unten`"
                        @click="move(i, 1)"
                      ><EuGlyph name="chevron-down" /></EuButton>
                      <EuButton
                        size="icon"
                        variant="ghost"
                        :aria-label="`${f.name} bearbeiten`"
                        data-testid="ticket-field-edit"
                        @click="dialog = f.id"
                      ><EuGlyph name="pencil" /></EuButton>
                      <EuButton
                        size="icon"
                        variant="ghost"
                        class="text-danger-text"
                        :aria-label="`${f.name} löschen`"
                        data-testid="ticket-field-delete"
                        @click="confirmDel = f.id"
                      ><EuGlyph name="trash" /></EuButton>
                    </span>
                  </td>
                </tr>
                <tr v-if="confirmDel === f.id">
                  <td
                    colspan="6"
                    class="border-t border-line px-3 py-2"
                  >
                    <EuNotice variant="warn">
                      <div class="flex flex-wrap items-center gap-2">
                        <span class="min-w-[200px] flex-1">
                          Feld „{{ f.name }}“ löschen? {{ usedBy(f.id) }} {{ usedBy(f.id) === 1 ? 'Ticket hat' : 'Tickets haben' }} einen Wert; die Werte bleiben im Verlauf.
                          <template v-if="f.id === 'patchnotes'"> Ohne dieses Feld gibt es keinen Patchnotes-Entwurf aus Releases.</template>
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
                          data-testid="ticket-field-delete-confirm"
                          @click="remove(f.id)"
                        >
                          Wirklich löschen
                        </EuButton>
                      </div>
                    </EuNotice>
                  </td>
                </tr>
              </template>
              <tr v-if="!cfg.fields.length">
                <td
                  colspan="6"
                  class="px-3 py-4 text-ink-dim"
                >
                  Noch keine eigenen Felder.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </EuCard>

      <EuCard>
        <EuCardHead>
          <EuLabel>STANDARDFELDER</EuLabel>
          <span class="text-[12px] text-ink-dim">Art, Stand, Priorität, Zuständig, PRs und Dateien gibt es immer</span>
        </EuCardHead>
        <div class="overflow-x-auto">
          <table class="w-full border-collapse text-[13px]">
            <thead>
              <tr>
                <th :class="TH">
                  FELD
                </th>
                <th :class="TH">
                  AN
                </th>
                <th :class="TH">
                  SICHTBARKEIT
                </th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="k in TICKET_SYS_FIELDS"
                :key="k"
                data-testid="ticket-sys-row"
                :data-sys="k"
              >
                <td :class="[TD, 'min-w-[220px]']">
                  <b class="text-ink">{{ TICKET_SYS_LABEL[k][0] }}</b>
                  <div class="text-[12px] text-ink-muted">
                    {{ TICKET_SYS_LABEL[k][1] }}
                  </div>
                </td>
                <td :class="TD">
                  <TicketConfigSwitch
                    v-model="cfg.sys[k].on"
                    :label="`${TICKET_SYS_LABEL[k][0]} an`"
                  />
                </td>
                <td :class="TD">
                  <EuInput
                    v-if="sysVisibilities(k)"
                    v-model="cfg.sys[k].member"
                    as="select"
                    size="s"
                    :disabled="!cfg.sys[k].on"
                    :aria-label="`${TICKET_SYS_LABEL[k][0]}: Sichtbarkeit`"
                  >
                    <option
                      v-for="v in sysVisibilities(k)"
                      :key="v"
                      :value="v"
                    >
                      {{ TICKET_VISIBILITY_LABEL[v] }}
                    </option>
                  </EuInput>
                  <span
                    v-else
                    class="text-[12px] text-ink-dim"
                  >{{ TICKET_VISIBILITY_LABEL.none }}</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </EuCard>
    </div>

    <EuCard
      class="min-[1180px]:sticky min-[1180px]:top-3"
      data-testid="ticket-field-preview"
    >
      <EuCardHead>
        <EuLabel>VORSCHAU</EuLabel>
        <div
          class="inline-flex overflow-hidden rounded-sm border border-line-control"
          role="group"
          aria-label="Art für die Vorschau"
        >
          <button
            v-for="k in WISH_KINDS"
            :key="k"
            type="button"
            class="min-h-8 cursor-pointer px-2.5 font-mono text-[11px]"
            :class="[prevKind === k ? 'bg-surface-300' : '', wishKeyClass(k)]"
            :aria-pressed="prevKind === k"
            :title="WISH_KIND_LABEL[k]"
            @click="prevKind = k"
          >
            {{ WISH_KIND_PREFIX[k] }}
          </button>
        </div>
      </EuCardHead>
      <div class="flex flex-col gap-4 px-5 py-4">
        <div class="flex flex-col gap-2">
          <EuLabel>MITGLIED REICHT EIN</EuLabel>
          <div
            v-if="askComponent || memberFields.length"
            class="flex flex-col gap-3"
            inert
          >
            <EuField
              v-if="askComponent"
              label="Welcher Bereich? (optional)"
              size="s"
            >
              <EuInput
                as="select"
                size="s"
                value=""
              >
                <option value="">
                  Weiß ich nicht
                </option>
                <option
                  v-for="c in cfg.components"
                  :key="c.id"
                >
                  {{ c.name }}
                </option>
              </EuInput>
            </EuField>
            <template
              v-for="f in memberFields"
              :key="f.id"
            >
              <div
                v-if="f.type === 'multi'"
                class="flex flex-col gap-1 text-[12px] text-ink-muted"
              >
                <span>{{ f.name }}{{ f.required ? ' *' : '' }}</span>
                <span class="flex flex-wrap gap-x-3 gap-y-1">
                  <label
                    v-for="o in f.options"
                    :key="o"
                    class="flex items-center gap-1.5 text-[13px] text-ink-soft"
                  ><input type="checkbox"> {{ o }}</label>
                </span>
                <span
                  v-if="f.help"
                  class="text-ink-dim"
                >{{ f.help }}</span>
              </div>
              <label
                v-else-if="f.type === 'bool'"
                class="flex items-center gap-2 text-[13px] text-ink-soft"
              ><input type="checkbox"> {{ f.name }}{{ f.required ? ' *' : '' }}</label>
              <EuField
                v-else
                :label="`${f.name}${f.required ? ' *' : ''}`"
                :hint="f.help || undefined"
                size="s"
              >
                <EuInput
                  v-if="f.type === 'select' || f.type === 'person'"
                  as="select"
                  size="s"
                  value=""
                >
                  <option value="">
                    {{ f.type === 'person' ? 'niemand' : 'bitte wählen' }}
                  </option>
                  <template v-if="f.type === 'select'">
                    <option
                      v-for="o in f.options"
                      :key="o"
                    >
                      {{ o }}
                    </option>
                  </template>
                </EuInput>
                <EuInput
                  v-else-if="f.type === 'long'"
                  as="textarea"
                  rows="2"
                />
                <EuInput
                  v-else
                  size="s"
                  :type="inputType(f)"
                  :placeholder="f.type === 'link' ? 'https://…' : undefined"
                />
              </EuField>
            </template>
          </div>
          <p
            v-else
            class="m-0 text-[13px] text-ink-dim"
          >
            Keine Zusatzfelder für diese Art.
          </p>
        </div>
        <div class="flex flex-col gap-2">
          <EuLabel>SCHUBLADE › WEITERE FELDER</EuLabel>
          <ul
            v-if="prevFields.length"
            class="m-0 flex list-none flex-col rounded-sm border border-line p-0"
          >
            <li
              v-for="f in prevFields"
              :key="f.id"
              class="flex items-center gap-2 border-t border-line px-3 py-2 text-[13px] first:border-t-0"
            >
              <span class="min-w-0 flex-1 truncate text-ink-muted">{{ f.name }}{{ f.required ? ' *' : '' }}</span>
              <span class="text-ink-dim">leer</span>
              <span
                class="inline-flex items-center gap-1 text-[11px] whitespace-nowrap"
                :class="f.member === 'none' ? 'text-ink-dim' : 'text-ok-text'"
              >
                <EuGlyph :name="f.member === 'none' ? 'eye-off' : 'eye'" /> {{ eyeText(f) }}
              </span>
            </li>
          </ul>
          <p
            v-else
            class="m-0 text-[13px] text-ink-dim"
          >
            keine
          </p>
        </div>
      </div>
    </EuCard>

    <TicketConfigFieldDialog
      v-if="dialog"
      :field="editing"
      :used="editing ? usedBy(editing.id) : 0"
      @close="dialog = null"
      @save="onSave"
    />
  </div>
</template>
