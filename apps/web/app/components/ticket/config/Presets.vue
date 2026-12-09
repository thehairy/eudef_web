<script setup lang="ts">
/*
 * Konfiguration › Presets: Checkliste (mit Pflichtpunkten) plus optional Priorität, Labels, Fälligkeit und
 * Beschreibung, die ein Ticket einer Sorte braucht. Anwenden von Hand, beim Anlegen oder beim Wechsel nach „In Arbeit“.
 * Ein neues Preset lässt sich auch aus der Checkliste eines fertigen Tickets übernehmen.
 */
import { TICKET_LIMITS } from '@eudef/domain'
import {
  newCfgId, TICKET_LINK_TARGETS, TICKET_PRESET_AUTO, TICKET_PRESET_AUTO_LABEL, type TicketConfig, type TicketPreset,
} from '~/utils/tickets'
import type { BoardData } from '~/utils/wish-types'
import { WISH_PRIORITIES, WISH_PRIORITY_LABEL } from '~/utils/wishes'

const props = defineProps<{ data: BoardData }>()
const cfg = defineModel<TicketConfig>({ required: true })

const full = computed(() => cfg.value.presets.length >= TICKET_LIMITS.presets)
const componentOptions = computed(() => cfg.value.components.map(c => ({ value: c.id, label: c.name })))
const labelOptions = computed(() => cfg.value.labels.map(l => ({ value: l, label: `#${l}` })))
const linkLabel = (path: string) => TICKET_LINK_TARGETS.find(t => t.path === path)?.label ?? path

const blank = (name: string): TicketPreset => ({
  id: newCfgId('p'), name, kinds: ['bug'], components: [], auto: 'none', priority: '', labels: [], dueDays: 0, body: '', note: '', items: [],
})
function addPreset() {
  if (full.value) return
  cfg.value.presets.push({ ...blank('Neues Preset'), items: [{ t: '', req: false, after: false, link: '' }] })
}

/* Preset aus Ticket: Checkliste und Art eines Tickets übernehmen */
const fromTickets = computed(() => props.data.wishes.filter(w => w.checklist.length))
function fromTicket(e: Event) {
  const el = e.target as HTMLSelectElement
  const w = props.data.wishes.find(x => String(x.id) === el.value)
  el.value = ''
  if (!w || full.value) return
  cfg.value.presets.push({
    ...blank(w.title.slice(0, TICKET_LIMITS.name)),
    kinds: [w.kind],
    note: `Aus ${w.key} übernommen`,
    items: w.checklist.slice(0, TICKET_LIMITS.presetItems).map(x => ({ t: x.t, req: x.req, after: x.after, link: x.link })),
  })
}

function addItem(p: TicketPreset) {
  if (p.items.length < TICKET_LIMITS.presetItems) p.items.push({ t: '', req: false, after: false, link: '' })
}

const confirmDel = ref<string | null>(null)
function remove(id: string) {
  cfg.value.presets = cfg.value.presets.filter(p => p.id !== id)
  confirmDel.value = null
}

/** „Setzt außerdem: Priorität Hoch · #datenschutz · fällig in 30 Tagen“ */
function extras(p: TicketPreset): string {
  return [
    p.priority ? `Priorität ${WISH_PRIORITY_LABEL[p.priority]}` : '',
    p.labels.map(l => `#${l}`).join(' '),
    p.dueDays ? `fällig in ${p.dueDays} Tagen` : '',
    p.body.trim() ? 'Beschreibungs-Vorlage' : '',
    p.components.length ? `nur ${p.components.map(id => cfg.value.components.find(c => c.id === id)?.name ?? id).join(', ')}` : '',
  ].filter(Boolean).join(' · ') || 'nichts weiter'
}
function setDue(p: TicketPreset, e: Event) {
  const n = Math.round(Number((e.target as HTMLInputElement).value))
  p.dueDays = Number.isFinite(n) ? Math.min(365, Math.max(0, n)) : 0
}
</script>

<template>
  <div class="grid items-start gap-4 min-[1180px]:grid-cols-[minmax(0,1fr)_340px]">
    <div class="flex min-w-0 flex-col gap-4">
      <EuNotice variant="info">
        Ein <b>Preset</b> bündelt, was ein Ticket einer bestimmten Sorte braucht: <b>Checkliste</b> (mit Pflichtpunkten), dazu optional
        Priorität, Labels, Fälligkeit und Beschreibung. Anwenden beim Anlegen, in der Schublade über „+ Preset“ oder automatisch.
      </EuNotice>

      <EuCard
        v-for="p in cfg.presets"
        :key="p.id"
        data-testid="ticket-preset"
        :data-preset="p.id"
      >
        <EuCardHead class="justify-start gap-2.5 px-4">
          <EuInput
            v-model="p.name"
            size="s"
            :maxlength="TICKET_LIMITS.name"
            class="min-w-[160px] flex-1 font-semibold"
            aria-label="Name des Presets"
            data-testid="ticket-preset-name"
          />
          <TicketConfigKinds
            v-model="p.kinds"
            :label="`Arten für ${p.name}`"
          />
          <label class="flex items-center gap-1.5 text-[12px] text-ink-muted">
            Automatisch
            <EuInput
              v-model="p.auto"
              as="select"
              size="s"
              data-testid="ticket-preset-auto"
            >
              <option
                v-for="a in TICKET_PRESET_AUTO"
                :key="a"
                :value="a"
              >
                {{ TICKET_PRESET_AUTO_LABEL[a] }}
              </option>
            </EuInput>
          </label>
          <EuButton
            size="icon"
            variant="ghost"
            class="text-danger-text"
            :aria-label="`Preset ${p.name} löschen`"
            data-testid="ticket-preset-delete"
            @click="confirmDel = p.id"
          >
            <EuGlyph name="trash" />
          </EuButton>
        </EuCardHead>
        <div class="flex flex-col gap-2 px-4 py-3">
          <EuNotice
            v-if="confirmDel === p.id"
            variant="warn"
          >
            <div class="flex flex-wrap items-center gap-2">
              <span class="min-w-[200px] flex-1">Preset „{{ p.name }}“ löschen? Bestehende Checklisten in Tickets bleiben.</span>
              <EuButton
                size="s"
                @click="confirmDel = null"
              >
                Abbrechen
              </EuButton>
              <EuButton
                size="s"
                variant="danger"
                data-testid="ticket-preset-delete-confirm"
                @click="remove(p.id)"
              >
                Wirklich löschen
              </EuButton>
            </div>
          </EuNotice>
          <p
            v-if="p.note"
            class="m-0 text-[12px] text-ink-muted"
          >
            {{ p.note }}
          </p>

          <ul class="m-0 flex list-none flex-col gap-1.5 p-0">
            <li
              v-for="(it, i) in p.items"
              :key="i"
              class="flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-sm border border-line bg-surface-100 px-2.5 py-1.5"
              data-testid="ticket-preset-item"
            >
              <EuInput
                v-model="it.t"
                size="s"
                maxlength="200"
                placeholder="Punkt der Checkliste"
                class="min-w-[200px] flex-1"
                :aria-label="`Punkt ${i + 1}`"
              />
              <label class="flex items-center gap-1.5 text-[12px] text-ink-muted">
                <TicketConfigSwitch
                  v-model="it.req"
                  :label="`Punkt ${i + 1}: Pflicht`"
                /> Pflicht
              </label>
              <label
                class="flex items-center gap-1.5 font-mono text-[10px] tracking-[0.06em]"
                :class="it.after ? 'text-gold-text' : 'text-ink-dim'"
                title="zählt erst für „Umgesetzt“"
              >
                <TicketConfigSwitch
                  v-model="it.after"
                  :label="`Punkt ${i + 1}: nach Deploy`"
                /> NACH DEPLOY
              </label>
              <EuInput
                v-model="it.link"
                as="select"
                size="s"
                class="max-w-[170px] text-[12px]"
                :aria-label="`Punkt ${i + 1}: Link ins Entwicklerportal`"
                :title="it.link ? `Link: ${linkLabel(it.link)}` : 'kein Link'"
              >
                <option value="">
                  kein Link
                </option>
                <option
                  v-for="t in TICKET_LINK_TARGETS"
                  :key="t.path"
                  :value="t.path"
                >
                  ↗ {{ t.label }}
                </option>
              </EuInput>
              <EuButton
                size="icon"
                variant="ghost"
                :aria-label="`Punkt ${i + 1} entfernen`"
                @click="p.items.splice(i, 1)"
              >
                <EuGlyph name="x" />
              </EuButton>
            </li>
          </ul>
          <div class="flex flex-wrap items-center gap-2">
            <EuButton
              size="s"
              :disabled="p.items.length >= TICKET_LIMITS.presetItems"
              data-testid="ticket-preset-item-add"
              @click="addItem(p)"
            >
              <EuGlyph name="plus" /> Punkt
            </EuButton>
            <span class="text-[12px] text-ink-dim">Setzt außerdem: {{ extras(p) }}</span>
          </div>

          <details class="rounded-sm border border-line">
            <summary
              class="cursor-pointer px-3 py-2 text-[13px] font-semibold text-ink-soft"
              data-testid="ticket-preset-more"
            >
              Weitere Einstellungen
            </summary>
            <div class="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-3 border-t border-line px-3 py-3">
              <div class="col-span-full flex flex-col gap-1 text-[12px] text-ink-muted">
                <span>Komponenten (leer = alle)</span>
                <TicketConfigPick
                  v-model="p.components"
                  :options="componentOptions"
                  label="Komponenten"
                  add="Komponente"
                  empty="alle"
                />
              </div>
              <EuField
                label="Priorität"
                size="s"
              >
                <EuInput
                  v-model="p.priority"
                  as="select"
                  size="s"
                >
                  <option value="">
                    nicht ändern
                  </option>
                  <option
                    v-for="pr in WISH_PRIORITIES"
                    :key="pr"
                    :value="pr"
                  >
                    {{ WISH_PRIORITY_LABEL[pr] }}
                  </option>
                </EuInput>
              </EuField>
              <EuField
                label="Fällig in Tagen (0 = keine)"
                size="s"
              >
                <EuInput
                  :value="p.dueDays"
                  type="number"
                  min="0"
                  max="365"
                  size="s"
                  @input="setDue(p, $event)"
                />
              </EuField>
              <div class="col-span-full flex flex-col gap-1 text-[12px] text-ink-muted">
                <span>Labels</span>
                <TicketConfigPick
                  v-model="p.labels"
                  :options="labelOptions"
                  :max="10"
                  label="Labels"
                  add="Label"
                  empty="keine"
                />
              </div>
              <EuField
                label="Beschreibungs-Vorlage beim Anlegen"
                size="s"
                class="col-span-full"
              >
                <EuInput
                  v-model="p.body"
                  as="textarea"
                  rows="3"
                  :maxlength="TICKET_LIMITS.text"
                  placeholder="keine"
                />
              </EuField>
              <EuField
                label="Notiz (nur hier sichtbar)"
                size="s"
                class="col-span-full"
              >
                <EuInput
                  v-model="p.note"
                  size="s"
                  maxlength="200"
                />
              </EuField>
            </div>
          </details>
        </div>
      </EuCard>

      <div class="flex flex-wrap items-center gap-2">
        <EuButton
          :disabled="full"
          data-testid="ticket-preset-add"
          @click="addPreset"
        >
          <EuGlyph name="plus" /> Preset anlegen
        </EuButton>
        <EuInput
          v-if="fromTickets.length"
          value=""
          as="select"
          class="w-[min(320px,100%)]"
          :disabled="full"
          aria-label="Preset aus Ticket übernehmen"
          data-testid="ticket-preset-from-ticket"
          @change="fromTicket"
        >
          <option value="">
            Aus Ticket übernehmen …
          </option>
          <option
            v-for="w in fromTickets"
            :key="w.id"
            :value="String(w.id)"
          >
            {{ w.key }} · {{ w.title }} ({{ w.checklist.length }} Punkte)
          </option>
        </EuInput>
      </div>
    </div>

    <EuCard class="min-[1180px]:sticky min-[1180px]:top-3">
      <EuCardHead>
        <EuLabel>PFLICHTPUNKTE</EuLabel>
      </EuCardHead>
      <div class="flex flex-col gap-2 px-5 py-4 text-[13px] leading-[1.55] text-ink-soft">
        <p class="m-0">
          Offene Pflichtpunkte <b class="text-ink">sperren nicht</b>, sie fragen nach: Wer nach „Im Test“ oder „Umgesetzt“ zieht, sieht die
          offenen Punkte und bestätigt mit „Trotzdem“ (steht dann im Verlauf).
        </p>
        <p class="m-0">
          Punkte mit <span class="font-mono text-[10px] tracking-[0.06em] text-gold-text">NACH DEPLOY</span> zählen erst für „Umgesetzt“.
          Mit der Regel „PR live“ bleibt ein Ticket dann in „Im Test“, bis sie abgehakt sind.
        </p>
        <p class="m-0">
          Auf der Karte zeigt <b class="text-warn-text">!</b> hinter ☑ offene Pflichtpunkte.
        </p>
        <p class="m-0 text-ink-muted">
          <b class="text-ink">Aus Ticket übernehmen</b> macht aus der Checkliste eines fertigen Tickets ein neues Preset (Art und Punkte).
        </p>
      </div>
    </EuCard>
  </div>
</template>
