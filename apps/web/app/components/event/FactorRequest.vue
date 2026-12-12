<script setup lang="ts">
/*
 * WUN-47: Faktor auf die Missionszeit, den jemand ohne „Alle Missionen verwalten“ im AAR eingetragen hat. Solange er
 * wartet, zählt Faktor 1. Wer „Alle Missionen verwalten“ hat, genehmigt (Stunden werden nachgebucht) oder lehnt mit
 * Pflicht-Begründung ab (Faktor 1 bleibt). Nach der Entscheidung bleibt der Stand sichtbar.
 */
import type { EventView } from '../../../server/lib/event'
import { apiError, fmtWhen } from '~/utils/format'

const props = defineProps<{ operationId: number, data: NonNullable<EventView['factorRequest']> }>()
const emit = defineEmits<{ changed: [] }>()
const toast = useToast()
const busy = ref(false)
const rejecting = ref(false)
const why = ref('')
const err = ref('')
const fac = computed(() => String(props.data.factor).replace('.', ','))

async function decide(approve: boolean) {
  if (!approve && !why.value.trim()) {
    err.value = 'Bitte eine Begründung angeben.'
    return
  }
  busy.value = true
  try {
    await $fetch(`/api/events/${props.operationId}/factor`, { method: 'POST', body: { approve, reason: approve ? '' : why.value } })
    toast.add({ title: approve ? `Faktor ${fac.value} genehmigt, Stunden nachgebucht.` : `Faktor ${fac.value} abgelehnt, es bleibt bei Faktor 1.`, color: 'success' })
    rejecting.value = false
    emit('changed')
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
  <EuNotice
    v-if="data.status === 'pending'"
    variant="warn"
    class="flex flex-col gap-2.5"
    data-testid="factor-request"
  >
    <span>
      <strong>Faktor {{ fac }} wartet auf Genehmigung.</strong>
      {{ data.by || 'Wer den AAR geschrieben hat' }} hat ihn ohne „Alle Missionen verwalten“ eingetragen. Bis zur Genehmigung zählt Faktor 1.
    </span>
    <span
      v-if="data.canDecide && !rejecting"
      class="flex flex-wrap gap-1.5"
    >
      <EuButton
        size="s"
        variant="primary"
        :disabled="busy"
        data-testid="factor-approve"
        @click="decide(true)"
      >Genehmigen</EuButton>
      <EuButton
        size="s"
        variant="danger"
        :disabled="busy"
        data-testid="factor-reject"
        @click="rejecting = true; why = ''; err = ''"
      >Ablehnen</EuButton>
    </span>
    <div
      v-else-if="data.canDecide"
      class="flex flex-wrap items-center gap-1.5"
    >
      <EuInput
        v-model="why"
        size="s"
        class="flex-[1_1_240px]"
        aria-label="Begründung der Ablehnung"
        placeholder="Begründung (Pflicht)"
        data-testid="factor-reject-reason"
        @input="err = ''"
      />
      <EuButton
        size="s"
        class="border-danger bg-danger text-white"
        :disabled="busy"
        data-testid="factor-reject-go"
        @click="decide(false)"
      >
        Ablehnen
      </EuButton>
      <EuButton
        size="s"
        @click="rejecting = false"
      >
        Abbrechen
      </EuButton>
      <span
        v-if="err"
        role="alert"
        class="flex-[1_1_100%] text-[12px] text-warn-text"
      >{{ err }}</span>
      <span class="flex-[1_1_100%] text-[11px] text-ink-dim">Abgelehnt bleibt es bei Faktor 1. Wer den AAR geschrieben hat, sieht die Begründung.</span>
    </div>
  </EuNotice>
  <p
    v-else
    class="m-0 text-[13px] text-ink-muted"
    data-testid="factor-request-done"
  >
    Faktor {{ fac }} {{ data.status === 'approved' ? 'genehmigt' : 'abgelehnt' }}<template v-if="data.decidedBy">
      von {{ data.decidedBy }}
    </template><template v-if="data.decidedAt">
      am {{ fmtWhen(data.decidedAt) }}
    </template><template v-if="data.status === 'rejected' && data.reason">
      : „{{ data.reason }}“ – es zählt Faktor 1
    </template>.
  </p>
</template>
