<script setup lang="ts">
/*
 * Konfiguration › Vorlagen & Antworten: Beschreibungs-Vorlage je Art (vorausgefüllt im Formular „Feedback & Wünsche“)
 * und Schnellantworten für das Kommentarfeld in der Schublade.
 */
import { TICKET_LIMITS, WISH_KINDS } from '@eudef/domain'
import { newCfgId, type TicketConfig } from '~/utils/tickets'
import { WISH_KIND_LABEL, WISH_KIND_PREFIX, wishKeyClass } from '~/utils/wishes'

const cfg = defineModel<TicketConfig>({ required: true })

function addCanned() {
  if (cfg.value.canned.length < TICKET_LIMITS.canned) cfg.value.canned.push({ id: newCfgId('a'), name: '', text: '' })
}
const confirmDel = ref<string | null>(null)
function remove(id: string) {
  cfg.value.canned = cfg.value.canned.filter(c => c.id !== id)
  confirmDel.value = null
}
</script>

<template>
  <div class="grid items-start gap-4 min-[1180px]:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
    <EuCard data-testid="ticket-templates">
      <EuCardHead>
        <EuLabel>BESCHREIBUNGS-VORLAGE JE ART</EuLabel>
      </EuCardHead>
      <div class="flex flex-col gap-3.5 px-5 py-4">
        <EuField
          v-for="k in WISH_KINDS"
          :key="k"
        >
          <template #label>
            <span><span
              class="font-mono text-[12px]"
              :class="wishKeyClass(k)"
            >{{ WISH_KIND_PREFIX[k] }}</span> {{ WISH_KIND_LABEL[k] }}: vorausgefüllt im Formular</span>
          </template>
          <EuInput
            v-model="cfg.templates[k]"
            as="textarea"
            rows="4"
            :maxlength="TICKET_LIMITS.text"
            placeholder="keine Vorlage"
            :data-testid="`ticket-template-${k}`"
          />
        </EuField>
      </div>
    </EuCard>

    <EuCard data-testid="ticket-canned">
      <EuCardHead>
        <EuLabel>SCHNELLANTWORTEN ({{ cfg.canned.length }})</EuLabel>
        <EuButton
          size="s"
          :disabled="cfg.canned.length >= TICKET_LIMITS.canned"
          data-testid="ticket-canned-add"
          @click="addCanned"
        >
          <EuGlyph name="plus" /> Antwort
        </EuButton>
      </EuCardHead>
      <div class="flex flex-col gap-2.5 px-5 py-4">
        <div
          v-for="c in cfg.canned"
          :key="c.id"
          class="flex flex-col gap-1.5 rounded-sm border border-line bg-surface-100 p-2.5"
          data-testid="ticket-canned-row"
        >
          <div class="flex items-center gap-2">
            <EuInput
              v-model="c.name"
              size="s"
              :maxlength="TICKET_LIMITS.name"
              placeholder="Name, z. B. Mehr Infos"
              class="min-w-0 flex-1 font-semibold"
              aria-label="Name der Schnellantwort"
            />
            <EuButton
              size="icon"
              variant="ghost"
              class="text-danger-text"
              :aria-label="`${c.name || 'Schnellantwort'} löschen`"
              @click="confirmDel = c.id"
            >
              <EuGlyph name="trash" />
            </EuButton>
          </div>
          <EuInput
            v-model="c.text"
            as="textarea"
            rows="2"
            :maxlength="TICKET_LIMITS.text"
            placeholder="Text an die Person"
            :aria-label="`Text der Schnellantwort ${c.name}`"
          />
          <div
            v-if="confirmDel === c.id"
            class="flex flex-wrap items-center gap-2 text-[13px] text-warn-text"
          >
            <span class="flex-1">„{{ c.name }}“ löschen?</span>
            <EuButton
              size="s"
              @click="confirmDel = null"
            >
              Abbrechen
            </EuButton>
            <EuButton
              size="s"
              variant="danger"
              @click="remove(c.id)"
            >
              Wirklich löschen
            </EuButton>
          </div>
        </div>
        <p
          v-if="!cfg.canned.length"
          class="m-0 text-[13px] text-ink-dim"
        >
          Noch keine Schnellantworten.
        </p>
        <p class="m-0 text-[12px] text-ink-dim">
          In der Schublade über „Schnellantwort“ am Kommentarfeld einfügbar.
        </p>
      </div>
    </EuCard>
  </div>
</template>
