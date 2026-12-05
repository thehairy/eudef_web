<script setup lang="ts">
/*
 * Pflicht-Feedback nach dem AAR (FB-01 bis FB-05): 4 Bewertungen 1–5 (der Zeus bewertet sich nicht selbst),
 * optional bester und schlechtester Spieler mit Begründung und drei Kommentare. Bis zur Abgabe wird die
 * Einsatzzeit zurückgehalten; das eigene Feedback ist 7 Tage lang bis 23:59 Uhr bearbeitbar.
 */
import { fmtHours } from '@eudef/domain'
import { apiError, fmtWhen } from '~/utils/format'

export interface MyFeedback {
  at: string | Date
  editedAt: string | Date | null
  mission: number
  zeus: number | null
  team: number
  lead: number
  best: number | null
  bestWhy: string
  worst: number | null
  worstWhy: string
  good: string
  change: string
  other: string
}
const props = defineProps<{
  operationId: number
  asZeus: boolean
  submitted: MyFeedback | null
  editable: boolean
  editUntil: string | Date
  heldHours: number
  offDutyOff: boolean
  others: { id: number, callsign: string }[]
}>()
const emit = defineEmits<{ saved: [] }>()
const toast = useToast()

const RATINGS = computed(() => [
  { key: 'mission', label: 'Mission insgesamt' },
  ...(props.asZeus ? [] : [{ key: 'zeus', label: 'Zeus' }]),
  { key: 'team', label: 'Eigenes Team' },
  { key: 'lead', label: 'Teamleitung' },
] as const)
type Key = 'mission' | 'zeus' | 'team' | 'lead'

const blank = () => ({ mission: null as number | null, zeus: null as number | null, team: null as number | null, lead: null as number | null, best: '' as number | '', bestWhy: '', worst: '' as number | '', worstWhy: '', good: '', change: '', other: '' })
const fx = reactive(blank())
const open = ref(!props.submitted)
const more = ref(false)
const msg = ref('')
function load() {
  const s = props.submitted
  Object.assign(fx, blank())
  if (s) {
    Object.assign(fx, { mission: s.mission, zeus: s.zeus, team: s.team, lead: s.lead, best: s.best ?? '', bestWhy: s.bestWhy, worst: s.worst ?? '', worstWhy: s.worstWhy, good: s.good, change: s.change, other: s.other })
    more.value = !!(s.good || s.change || s.other)
  }
}
load()
watch(() => props.submitted, () => {
  load()
  open.value = !props.submitted
})

const busy = ref(false)
async function submit() {
  const miss = RATINGS.value.filter(r => fx[r.key as Key] == null).map(r => r.label)
  if (miss.length) {
    msg.value = `Bitte noch bewerten: ${miss.join(', ')}.`
    return
  }
  msg.value = ''
  busy.value = true
  try {
    await $fetch(`/api/events/${props.operationId}/feedback`, {
      method: 'POST',
      body: { ...fx, zeus: props.asZeus ? null : fx.zeus, best: fx.best || null, worst: fx.worst || null },
    })
    toast.add({ title: props.submitted ? 'Feedback geändert' : (props.heldHours ? `Danke! ${fmtHours(props.heldHours)} gutgeschrieben.` : 'Danke für dein Feedback!'), color: 'success' })
    emit('saved')
  }
  catch (e) {
    msg.value = apiError(e).message
  }
  finally {
    busy.value = false
  }
}
</script>

<template>
  <!-- Abgegeben -->
  <EuCard
    v-if="submitted && !open"
    data-testid="feedback-done"
  >
    <div class="flex flex-wrap items-center gap-x-4 gap-y-2 p-4">
      <span class="text-[14px] text-ink-soft">✓ Feedback abgegeben am {{ fmtWhen(submitted.at) }}<span
        v-if="submitted.editedAt"
        class="text-ink-dim"
      > · bearbeitet {{ fmtWhen(submitted.editedAt) }}</span></span>
      <span class="text-[12px] text-ink-dim">{{ editable ? `Bearbeitbar bis ${fmtWhen(editUntil)}.` : 'Die Frist zum Bearbeiten ist abgelaufen.' }}</span>
      <EuButton
        v-if="editable"
        size="s"
        class="ml-auto"
        data-testid="feedback-edit"
        @click="open = true"
      >
        Feedback bearbeiten
      </EuButton>
    </div>
  </EuCard>

  <!-- Formular -->
  <section
    v-else
    class="rounded-md border border-gold-line bg-surface-200"
    data-testid="feedback-form"
  >
    <div class="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line px-5 py-3.5">
      <EuLabel class="text-gold-text">
        {{ submitted ? 'FEEDBACK BEARBEITEN' : 'FEEDBACK AUSSTEHEND' }}
      </EuLabel>
      <span class="text-[13px] text-ink-soft">
        <template v-if="submitted">Änderungen sind bis {{ fmtWhen(editUntil) }} möglich.</template>
        <template v-else-if="heldHours">Deine <strong class="text-ink">{{ fmtHours(heldHours) }}</strong> Einsatzzeit werden zurückgehalten, bis du Feedback gegeben hast – {{ asZeus ? 3 : 4 }} kurze Bewertungen, alles Weitere optional.</template>
        <template v-else>{{ asZeus ? 3 : 4 }} kurze Bewertungen, alles Weitere optional.</template>
        <template v-if="offDutyOff"> Offduty: Es werden keine Zeiten gutgeschrieben.</template>
      </span>
      <EuButton
        v-if="submitted"
        size="s"
        variant="ghost"
        class="ml-auto"
        @click="open = false"
      >
        Abbrechen
      </EuButton>
    </div>
    <div class="flex flex-col gap-4 p-5">
      <div
        class="grid gap-3 sm:grid-cols-2"
        :class="RATINGS.length > 3 ? 'xl:grid-cols-4' : 'lg:grid-cols-3'"
      >
        <div
          v-for="r in RATINGS"
          :key="r.key"
          class="flex flex-col gap-1.5"
        >
          <span class="text-[13px] text-ink-muted">{{ r.label }}</span>
          <span
            class="flex gap-1.5"
            role="group"
            :aria-label="r.label"
          >
            <EuButton
              v-for="n in 5"
              :key="n"
              size="icon"
              :aria-pressed="fx[r.key as Key] === n"
              :data-testid="`fb-${r.key}-${n}`"
              @click="fx[r.key as Key] = n"
            >
              {{ n }}
            </EuButton>
          </span>
        </div>
      </div>
      <p class="m-0 text-[12px] text-ink-dim">
        1 = schlecht · 5 = sehr gut. Feedback zu einzelnen Personen gibst du unten in der Besetzung über „Feedback“.
      </p>
      <div class="grid gap-3 sm:grid-cols-2">
        <div class="flex flex-col gap-2">
          <EuField>
            <template #label>
              <span>Bester Spieler <span class="text-[12px] text-ink-dim">(optional)</span></span>
            </template>
            <EuInput
              v-model="fx.best"
              as="select"
              data-testid="fb-best"
            >
              <option value="">
                —
              </option>
              <option
                v-for="o in others"
                :key="o.id"
                :value="o.id"
              >
                {{ o.callsign }}
              </option>
            </EuInput>
          </EuField>
          <EuInput
            v-if="fx.best"
            v-model="fx.bestWhy"
            placeholder="Warum? (optional)"
          />
        </div>
        <div class="flex flex-col gap-2">
          <EuField>
            <template #label>
              <span>Schlechtester Spieler <span class="text-[12px] text-ink-dim">(optional)</span></span>
            </template>
            <EuInput
              v-model="fx.worst"
              as="select"
              data-testid="fb-worst"
            >
              <option value="">
                —
              </option>
              <option
                v-for="o in others"
                :key="o.id"
                :value="o.id"
              >
                {{ o.callsign }}
              </option>
            </EuInput>
          </EuField>
          <EuInput
            v-if="fx.worst"
            v-model="fx.worstWhy"
            placeholder="Warum? (optional)"
          />
        </div>
      </div>
      <EuButton
        v-if="!more"
        size="s"
        variant="ghost"
        class="self-start"
        data-testid="fb-more"
        @click="more = true"
      >
        + Kommentar hinzufügen (optional)
      </EuButton>
      <div
        v-else
        class="grid gap-3 md:grid-cols-3"
      >
        <EuField label="Was lief gut?">
          <EuInput
            v-model="fx.good"
            as="textarea"
            rows="2"
            data-testid="fb-good"
          />
        </EuField>
        <EuField label="Was sollten wir ändern?">
          <EuInput
            v-model="fx.change"
            as="textarea"
            rows="2"
          />
        </EuField>
        <EuField label="Sonstiges">
          <EuInput
            v-model="fx.other"
            as="textarea"
            rows="2"
          />
        </EuField>
      </div>
      <p
        v-if="msg"
        class="m-0 text-[13px] text-gold-text"
        role="alert"
      >
        {{ msg }}
      </p>
      <div>
        <EuButton
          variant="primary"
          :disabled="busy"
          data-testid="fb-submit"
          @click="submit"
        >
          {{ submitted ? 'Änderungen speichern' : 'Feedback abgeben' }}
        </EuButton>
      </div>
    </div>
  </section>
</template>
