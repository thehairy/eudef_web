<script setup lang="ts">
/*
 * Freischaltungsseite: Termin für Kennenlernen & Techcheck anfragen.
 * Der Anwärter kreuzt Wunschtermine aus den freien Zeiten der Prüfer an; ein Prüfer bestätigt einen davon.
 * Wer welchen Termin anbietet, sieht der Anwärter nicht.
 */
import { INTERVIEW_MAX_OPTIONS } from '@eudef/domain'
import { apiError, fmtSlot, fmtSlotDay, fmtSlotTime } from '~/utils/format'

interface Slot { at: string, free: number }
interface InterviewState {
  request: {
    status: 'open' | 'scheduled' | 'declined' | 'cancelled' | 'expired'
    active: boolean
    options: string[]
    note: string
    scheduledAt: string | null
    interviewer: string | null
    reason: string
    byCandidate: boolean
  } | null
  slots: Slot[]
  slotMinutes: number
  /** Kein Termin frei: die Prüfer wurden (heute) benachrichtigt */
  prueferInformiert?: boolean
}

const props = defineProps<{ data: InterviewState }>()
const emit = defineEmits<{ changed: [] }>()
const toast = useToast()

const req = computed(() => props.data.request)
const chosen = ref<string[]>([])
const note = ref('')
const reason = ref('')
const confirmCancel = ref(false)
const busy = ref(false)

/** Freie Termine nach Tag gruppiert */
const days = computed(() => {
  const out: { day: string, slots: Slot[] }[] = []
  for (const s of props.data.slots) {
    const day = fmtSlotDay(s.at)
    const last = out.at(-1)
    if (last && last.day === day) last.slots.push(s)
    else out.push({ day, slots: [s] })
  }
  return out
})

function toggle(at: string) {
  if (chosen.value.includes(at)) chosen.value = chosen.value.filter(x => x !== at)
  else if (chosen.value.length < INTERVIEW_MAX_OPTIONS) chosen.value = [...chosen.value, at]
  else toast.add({ title: `Höchstens ${INTERVIEW_MAX_OPTIONS} Wunschtermine.`, color: 'warning' })
}

async function send(fn: () => Promise<unknown>, done: string) {
  busy.value = true
  try {
    await fn()
    toast.add({ title: done, color: 'success' })
    chosen.value = []
    note.value = ''
    reason.value = ''
    confirmCancel.value = false
    emit('changed')
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
    emit('changed')
  }
  finally {
    busy.value = false
  }
}

const submit = () => send(() => $fetch('/api/interviews/mine', { method: 'POST', body: { options: chosen.value, note: note.value } }), 'Anfrage gesendet.')
const cancel = () => send(() => $fetch('/api/interviews/mine/cancel', { method: 'POST', body: { reason: reason.value } }), req.value?.status === 'scheduled' ? 'Termin abgesagt.' : 'Anfrage zurückgezogen.')

const closedText = computed(() => {
  const r = req.value
  if (!r || r.active) return ''
  if (r.status === 'expired') return 'Deine Wunschtermine sind verstrichen, ohne dass ein Prüfer Zeit hatte. Bitte wähle neue.'
  if (r.status === 'declined') return `Deine Anfrage wurde abgelehnt${r.reason ? `: „${r.reason}“` : '.'} Du kannst neue Wunschtermine wählen.`
  if (r.status === 'cancelled' && !r.byCandidate) return `Dein Termin wurde abgesagt${r.reason ? `: „${r.reason}“` : '.'} Bitte wähle neue Wunschtermine.`
  return ''
})
</script>

<template>
  <EuCard
    aria-label="Termin für Kennenlernen und Techcheck"
    data-testid="interview-card"
  >
    <EuCardHead>
      <EuLabel>KENNENLERNEN & TECHCHECK · TERMIN</EuLabel>
      <EuChip
        v-if="req?.active"
        :variant="req.status === 'scheduled' ? 'ok' : 'pending'"
      >
        {{ req.status === 'scheduled' ? 'Bestätigt' : 'Angefragt' }}
      </EuChip>
    </EuCardHead>

    <!-- Bestätigter Termin -->
    <div
      v-if="req?.active && req.status === 'scheduled'"
      class="flex flex-col gap-3 px-5 py-4"
    >
      <p class="m-0 text-[15px]">
        Dein Termin: <strong>{{ fmtSlot(req.scheduledAt!) }}</strong><template v-if="req.interviewer">
          mit <strong>{{ req.interviewer }}</strong>
        </template> auf unserem TeamSpeak.
      </p>
      <p class="m-0 text-[13px] text-ink-muted">
        Plane etwa {{ data.slotMinutes }} Minuten ein. Halte Arma 3 mit dem Modset bereit und ein funktionierendes Headset.
      </p>
      <div
        v-if="!confirmCancel"
      >
        <EuButton
          size="s"
          variant="danger"
          @click="confirmCancel = true"
        >
          Termin absagen …
        </EuButton>
      </div>
      <div
        v-else
        class="flex flex-wrap items-end gap-2"
      >
        <EuField
          label="Grund (optional)"
          class="min-w-[240px] flex-1"
        >
          <EuInput
            v-model="reason"
            maxlength="500"
          />
        </EuField>
        <EuButton
          variant="danger"
          :disabled="busy"
          data-testid="interview-cancel"
          @click="cancel"
        >
          Termin absagen
        </EuButton>
        <EuButton
          variant="ghost"
          @click="confirmCancel = false"
        >
          Doch nicht
        </EuButton>
      </div>
    </div>

    <!-- Anfrage läuft -->
    <div
      v-else-if="req?.active"
      class="flex flex-col gap-3 px-5 py-4"
    >
      <p class="m-0 text-[14px]">
        Deine Anfrage ist bei uns. Ein Prüfer bestätigt einen deiner Wunschtermine; du siehst ihn dann hier und bekommst eine
        Nachricht auf Discord.
      </p>
      <ul class="m-0 flex list-none flex-wrap gap-2 p-0">
        <li
          v-for="o in req.options"
          :key="o"
        >
          <EuChip variant="muted">
            {{ fmtSlot(o) }}
          </EuChip>
        </li>
      </ul>
      <div
        v-if="!confirmCancel"
      >
        <EuButton
          size="s"
          variant="danger"
          @click="confirmCancel = true"
        >
          Anfrage zurückziehen …
        </EuButton>
      </div>
      <div
        v-else
        class="flex flex-wrap items-end gap-2"
      >
        <EuField
          label="Grund (optional)"
          class="min-w-[240px] flex-1"
        >
          <EuInput
            v-model="reason"
            maxlength="500"
          />
        </EuField>
        <EuButton
          variant="danger"
          :disabled="busy"
          data-testid="interview-cancel"
          @click="cancel"
        >
          Anfrage zurückziehen
        </EuButton>
        <EuButton
          variant="ghost"
          @click="confirmCancel = false"
        >
          Doch nicht
        </EuButton>
      </div>
    </div>

    <!-- Wunschtermine wählen -->
    <div
      v-else
      class="flex flex-col gap-4 px-5 py-4"
    >
      <EuNotice
        v-if="closedText"
        variant="warn"
      >
        {{ closedText }}
      </EuNotice>
      <p class="m-0 text-[14px] text-ink-soft">
        Wähle bis zu {{ INTERVIEW_MAX_OPTIONS }} Zeiten, die dir passen ({{ data.slotMinutes }} Minuten, auf unserem TeamSpeak). Je mehr
        du wählst, desto schneller findet sich ein Prüfer.
      </p>
      <p
        v-if="!days.length"
        class="m-0 text-[13px] text-ink-dim"
        data-testid="interview-none"
      >
        Gerade sind keine Termine frei.<template v-if="data.prueferInformiert">
          Wir haben unseren Prüfern Bescheid gegeben, dass du einen Termin suchst.
        </template> Schau später wieder vorbei oder melde dich auf unserem Discord.
      </p>
      <div
        v-for="d in days"
        :key="d.day"
        class="flex flex-col gap-1.5"
      >
        <EuLabel
          as="p"
          class="m-0 text-ink-muted"
        >
          {{ d.day }}
        </EuLabel>
        <div
          class="flex flex-wrap gap-2"
          role="group"
          :aria-label="d.day"
        >
          <EuButton
            v-for="s in d.slots"
            :key="s.at"
            size="s"
            :aria-pressed="chosen.includes(s.at) ? 'true' : 'false'"
            data-testid="interview-slot"
            @click="toggle(s.at)"
          >
            {{ fmtSlotTime(s.at) }}
          </EuButton>
        </div>
      </div>
      <template v-if="days.length">
        <EuField
          label="Hinweis (optional)"
          hint="z. B. ab wann du Zeit hast oder ob du schon ein Callsign im Kopf hast."
        >
          <EuInput
            v-model="note"
            as="textarea"
            rows="2"
            maxlength="500"
          />
        </EuField>
        <div class="flex flex-wrap items-center gap-3">
          <EuButton
            variant="primary"
            :disabled="!chosen.length || busy"
            @click="submit"
          >
            {{ chosen.length > 1 ? `${chosen.length} Wunschtermine anfragen` : 'Termin anfragen' }}
          </EuButton>
          <span
            v-if="chosen.length"
            class="text-[12px] text-ink-muted"
          >{{ chosen.length }} von höchstens {{ INTERVIEW_MAX_OPTIONS }} gewählt</span>
        </div>
      </template>
    </div>
  </EuCard>
</template>
