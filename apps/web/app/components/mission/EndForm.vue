<script setup lang="ts">
/*
 * „Mission beenden“: früher fertig, fertig (nach dem geplanten Ende, Überziehung) oder abgebrochen. Bei Abbruch optional ein Grund und die Stundenregel
 * (normale Zeit, keine, anteilig, nur Kern-Infanterie). Das Ende wird auf jetzt gesetzt, der AAR öffnet sofort;
 * Grund und Stundenregel lassen sich im AAR noch ändern.
 */
import { apiError } from '~/utils/format'

const props = defineProps<{
  missionId: number
  /** geplantes Ende „HH:MM“ */
  plannedEnd: string
  /** Geplantes Ende schon vorbei (Überziehung) */
  overtime?: boolean
  options: { key: string, label: string, hint: string }[]
}>()
const emit = defineEmits<{ close: [], ended: [] }>()
const toast = useToast()

const aborted = ref(false)
const reason = ref('')
const hours = ref<string | null>(null)
const busy = ref(false)
const hint = computed(() => props.options.find(o => o.key === hours.value)?.hint ?? '')
const missing = computed(() => aborted.value && props.options.length > 0 && !hours.value)

async function submit() {
  if (missing.value) {
    toast.add({ title: 'Bitte wählen, wie die Stunden gutgeschrieben werden.', color: 'error' })
    return
  }
  busy.value = true
  try {
    await $fetch(`/api/missions/${props.missionId}/end`, {
      method: 'POST',
      body: { aborted: aborted.value, reason: aborted.value ? reason.value : '', hours: aborted.value ? hours.value : null },
    })
    toast.add({ title: aborted.value ? 'Mission abgebrochen – der AAR ist jetzt offen.' : 'Mission beendet – der AAR ist jetzt offen.', color: 'success' })
    emit('ended')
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
  <section
    class="mb-6 rounded-md border border-accent bg-surface-200 p-6"
    aria-labelledby="end-title"
    data-testid="end-form"
  >
    <div class="mb-4 flex flex-wrap items-baseline justify-between gap-3">
      <h2
        id="end-title"
        class="m-0 font-display text-[22px] font-bold uppercase"
      >
        Mission beenden
      </h2>
      <span class="font-mono text-[11px] tracking-[0.04em] text-ink-muted">Geplant bis {{ plannedEnd }} Uhr{{ overtime ? ' (überzogen)' : '' }} · das Ende wird auf jetzt gesetzt, der AAR öffnet sofort.</span>
    </div>
    <div class="flex flex-col gap-4">
      <div
        class="flex flex-wrap gap-1.5"
        role="group"
        aria-label="Wie endet die Mission?"
      >
        <EuButton
          :aria-pressed="!aborted"
          data-testid="end-regular"
          @click="aborted = false"
        >
          {{ overtime ? 'Fertig' : 'Früher fertig' }}
        </EuButton>
        <EuButton
          :aria-pressed="aborted"
          data-testid="end-aborted"
          @click="aborted = true"
        >
          Abgebrochen
        </EuButton>
      </div>
      <p
        v-if="!aborted"
        class="m-0 text-[13px] text-ink-soft"
      >
        Die Mission ist regulär zu Ende, nur früher als geplant. Im AAR gilt die gespielte Zeit bis jetzt.
      </p>
      <template v-else>
        <EuField
          label="Grund (optional)"
          hint="Z. B. Serverabsturz, zu wenige Spieler, Mod-Probleme. Steht im Missionsverlauf und im AAR."
        >
          <EuInput
            v-model="reason"
            maxlength="512"
            placeholder="Warum wurde abgebrochen?"
            data-testid="end-reason"
          />
        </EuField>
        <div
          v-if="options.length"
          class="flex flex-col gap-2"
        >
          <EuLabel>STUNDEN</EuLabel>
          <div
            class="flex flex-wrap gap-1.5"
            role="group"
            aria-label="Stunden bei Abbruch"
          >
            <EuButton
              v-for="o in options"
              :key="o.key"
              size="s"
              :aria-pressed="hours === o.key"
              :data-testid="`end-hours-${o.key}`"
              @click="hours = o.key"
            >
              {{ o.label }}
            </EuButton>
          </div>
          <p class="m-0 text-[13px] text-ink-soft">
            {{ hint || 'Wähle, wie die Teilnehmer Stunden bekommen. Der AAR übernimmt die Wahl, dort lässt sie sich noch ändern.' }}
          </p>
        </div>
        <p
          v-else
          class="m-0 text-[13px] text-ink-soft"
        >
          Offduty schreibt keine Zeiten gut, daher gibt es keine Stundenregel.
        </p>
      </template>
      <div class="flex justify-end gap-2">
        <EuButton @click="emit('close')">
          Zurück
        </EuButton>
        <EuButton
          :variant="aborted ? 'danger' : 'primary'"
          :disabled="busy || missing"
          data-testid="end-submit"
          @click="submit"
        >
          {{ aborted ? 'Mission abbrechen' : 'Mission jetzt beenden' }}
        </EuButton>
      </div>
    </div>
  </section>
</template>
