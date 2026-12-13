<script setup lang="ts">
/** Kalender: Sperrtag anlegen, ändern oder entfernen (nur „Missionsvorplanung“). Sperrt den ganzen Tag. */
import { PLAN_LIMITS } from '@eudef/domain'
import { apiError } from '~/utils/format'
import { type CalBlock, type CalData, calDay } from '~/utils/mission-calendar'

const props = defineProps<{ data: CalData, block?: CalBlock | null, day?: string | null }>()
const emit = defineEmits<{ close: [], saved: [] }>()
const toast = useToast()
const form = reactive({ day: props.block?.day ?? props.day ?? props.data.today, label: props.block?.label ?? '', note: props.block?.note ?? '' })
const err = ref('')
const busy = ref(false)

async function save() {
  err.value = ''
  if (!form.label.trim()) {
    err.value = 'Bezeichnung fehlt.'
    return
  }
  busy.value = true
  try {
    await $fetch('/api/mission-calendar/blocks', { method: 'POST', body: { id: props.block?.id ?? null, ...form } })
    toast.add({ title: `Sperrtag ${calDay(form.day)}: ${form.label.trim()}`, color: 'success' })
    emit('saved')
  }
  catch (e) {
    err.value = apiError(e).message
  }
  finally {
    busy.value = false
  }
}
async function remove() {
  if (!props.block) return
  busy.value = true
  try {
    await $fetch(`/api/mission-calendar/blocks/${props.block.id}`, { method: 'DELETE' })
    toast.add({ title: 'Sperrtag entfernt.', color: 'success' })
    emit('saved')
  }
  catch (e) {
    err.value = apiError(e).message
  }
  finally {
    busy.value = false
  }
}
</script>

<template>
  <CalendarDrawer
    eyebrow="Nur Vorplanung"
    :title="block ? 'Sperrtag bearbeiten' : 'Sperrtag anlegen'"
    @close="emit('close')"
  >
    <EuField
      label="Datum"
      required
    >
      <EuInput
        v-model="form.day"
        type="date"
        :min="data.today"
        data-testid="cal-block-day"
      />
    </EuField>
    <EuField
      label="Bezeichnung"
      required
    >
      <EuInput
        v-model="form.label"
        :maxlength="PLAN_LIMITS.blockLabel"
        placeholder="z. B. Feiertag, Serverwartung"
        data-testid="cal-block-label"
      />
    </EuField>
    <EuField
      label="Hinweis"
      optional
    >
      <EuInput
        v-model="form.note"
        :maxlength="PLAN_LIMITS.blockNote"
      />
    </EuField>
    <p class="m-0 text-[12.5px] text-ink-muted">
      An einem Sperrtag kann niemand eine Mission vorplanen. Sperrtage dürfen auch nach der Freigabegrenze liegen. Steht an
      dem Tag schon etwas, musst du es erst verschieben oder absagen.
    </p>
    <p
      v-if="err"
      class="m-0 text-[13px] text-danger-text"
      data-testid="cal-block-error"
    >
      {{ err }}
    </p>
    <template #foot>
      <EuButton
        variant="primary"
        :disabled="busy"
        data-testid="cal-block-save"
        @click="save"
      >
        Speichern
      </EuButton>
      <EuButton
        v-if="block"
        variant="danger"
        :disabled="busy"
        data-testid="cal-block-remove"
        @click="remove"
      >
        Sperrtag entfernen
      </EuButton>
      <EuButton @click="emit('close')">
        Abbrechen
      </EuButton>
    </template>
  </CalendarDrawer>
</template>
