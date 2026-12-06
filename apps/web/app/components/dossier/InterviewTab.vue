<script setup lang="ts">
/*
 * Profil-Reiter „Anwesenheit“ (nur im eigenen Profil, Recht „Anwärter aufnehmen“):
 * Wochenraster und gesperrte Tage für Gesprächstermine, offene Terminanfragen von Anwärtern
 * (einen Wunschtermin bestätigen oder ablehnen), bestätigte Termine (absagen) und kürzlich abgeschlossene.
 */
import { formatMinute, INTERVIEW_HORIZON_DAYS, INTERVIEW_LEAD_HOURS, minuteOfDay, WEEKDAYS } from '@eudef/domain'
import { apiError, fmtDay, fmtSlot, fmtSlotDay, fmtSlotTime, fmtWhen } from '~/utils/format'

const emit = defineEmits<{ changed: [] }>()
const toast = useToast()
const { data, refresh } = await useFetch('/api/interviews')

/* ---------- Anwesenheit ---------- */
interface Row { weekday: number, start: string, end: string }
const rows = ref<Row[]>([])
const blocked = ref<string[]>([])
const newBlock = ref('')
const dirty = ref(false)
function load() {
  const a = data.value?.availability
  rows.value = (a?.windows ?? []).map(w => ({ weekday: w.weekday, start: formatMinute(w.startMinute), end: formatMinute(w.endMinute === 1440 ? 0 : w.endMinute) }))
  blocked.value = [...(a?.blockedDays ?? [])]
  dirty.value = false
}
watch(() => data.value?.availability, load, { immediate: true })

function addRow() {
  const last = rows.value.at(-1)
  rows.value.push(last ? { ...last, weekday: last.weekday % 7 + 1 } : { weekday: 5, start: '16:30', end: '18:00' })
  dirty.value = true
}
function removeRow(i: number) {
  rows.value.splice(i, 1)
  dirty.value = true
}
function addBlock() {
  if (newBlock.value && !blocked.value.includes(newBlock.value)) {
    blocked.value = [...blocked.value, newBlock.value].sort()
    dirty.value = true
  }
  newBlock.value = ''
}
function removeBlock(day: string) {
  blocked.value = blocked.value.filter(d => d !== day)
  dirty.value = true
}

const busy = ref<string | null>(null)
async function run(key: string, fn: () => Promise<unknown>, done: string) {
  busy.value = key
  try {
    await fn()
    toast.add({ title: done, color: 'success' })
    await refresh()
    emit('changed')
    return true
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
    return false
  }
  finally {
    busy.value = null
  }
}

async function save() {
  const windows: { weekday: number, startMinute: number, endMinute: number }[] = []
  for (const r of rows.value) {
    const start = minuteOfDay(r.start)
    let end = minuteOfDay(r.end)
    // 00:00 als Ende heißt Mitternacht
    if (end === 0) end = 1440
    if (start === null || end === null) {
      toast.add({ title: 'Bitte gib Beginn und Ende als Uhrzeit an.', color: 'error' })
      return
    }
    windows.push({ weekday: Number(r.weekday), startMinute: start, endMinute: end })
  }
  await run('save', () => $fetch('/api/interviews/availability', { method: 'PUT', body: { windows, blockedDays: blocked.value } }), 'Anwesenheit gespeichert.')
}

/* ---------- Anfragen ---------- */
const picked = ref<Record<number, string>>({})
const declineFor = ref<number | null>(null)
const cancelFor = ref<number | null>(null)
const reason = ref('')

function openReason(kind: 'decline' | 'cancel', id: number) {
  reason.value = ''
  declineFor.value = kind === 'decline' ? id : null
  cancelFor.value = kind === 'cancel' ? id : null
}

async function schedule(id: number) {
  const at = picked.value[id]
  if (!at) return
  await run(`schedule-${id}`, () => $fetch(`/api/interviews/${id}/schedule`, { method: 'POST', body: { at } }), `Termin am ${fmtSlot(at)} bestätigt.`)
}
async function decline(id: number) {
  if (await run(`decline-${id}`, () => $fetch(`/api/interviews/${id}/decline`, { method: 'POST', body: { reason: reason.value } }), 'Anfrage abgelehnt.')) declineFor.value = null
}
async function cancel(id: number) {
  if (await run(`cancel-${id}`, () => $fetch(`/api/interviews/${id}/cancel`, { method: 'POST', body: { reason: reason.value } }), 'Termin abgesagt.')) cancelFor.value = null
}

function optionHint(o: { mine: boolean, busy: boolean, free: number }) {
  if (o.busy) return 'du hast da schon einen Termin'
  if (o.mine) return o.free > 1 ? `du bist da · ${o.free} Prüfer frei` : 'du bist da'
  return o.free ? `${o.free} Prüfer frei, du nicht` : 'niemand eingetragen'
}
</script>

<template>
  <div
    v-if="data"
    class="flex max-w-[1000px] flex-col gap-4"
    data-testid="interviews"
  >
    <!-- Offene Anfragen -->
    <EuCard aria-label="Offene Terminanfragen">
      <EuCardHead>
        <EuLabel>OFFENE TERMINANFRAGEN · KENNENLERNEN & TECHCHECK</EuLabel>
        <EuChip :variant="data.open.length ? 'pending' : 'muted'">
          {{ data.open.length }} offen
        </EuChip>
      </EuCardHead>
      <p
        v-if="!data.open.length"
        class="m-0 px-5 py-4 text-[13px] text-ink-dim"
      >
        Keine offenen Anfragen.
      </p>
      <ul class="m-0 list-none p-0">
        <li
          v-for="r in data.open"
          :key="r.id"
          class="flex flex-col gap-3 border-t border-line px-5 py-4 first:border-t-0"
          :data-testid="`interview-open-${r.id}`"
        >
          <div class="flex flex-wrap items-baseline justify-between gap-2">
            <span class="text-[15px]"><strong>{{ r.name }}</strong> <span class="text-[12px] text-ink-muted">· angefragt {{ fmtWhen(r.createdAt) }}</span></span>
          </div>
          <p
            v-if="r.note"
            class="m-0 whitespace-pre-line text-[13px] text-ink-soft"
          >
            „{{ r.note }}“
          </p>
          <div
            class="flex flex-wrap gap-2"
            role="group"
            :aria-label="`Wunschtermine von ${r.name}`"
          >
            <EuButton
              v-for="o in r.options"
              :key="o.at"
              size="s"
              :variant="o.mine ? 'accent' : 'secondary'"
              class="flex-col items-start gap-0 py-1.5"
              :aria-pressed="picked[r.id] === o.at ? 'true' : 'false'"
              :disabled="o.busy"
              @click="picked[r.id] = o.at"
            >
              <span>{{ fmtSlot(o.at) }}</span>
              <span class="text-[11px] font-normal text-ink-muted">{{ optionHint(o) }}</span>
            </EuButton>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <EuButton
              size="s"
              variant="primary"
              :disabled="!picked[r.id] || busy === `schedule-${r.id}`"
              @click="schedule(r.id)"
            >
              Termin bestätigen
            </EuButton>
            <EuButton
              size="s"
              variant="danger"
              @click="openReason('decline', r.id)"
            >
              Ablehnen …
            </EuButton>
          </div>
          <div
            v-if="declineFor === r.id"
            class="flex flex-wrap items-end gap-2"
          >
            <EuField
              label="Grund (geht an den Anwärter)"
              class="min-w-[260px] flex-1"
            >
              <EuInput
                v-model="reason"
                maxlength="500"
                placeholder="z. B. Keiner der Termine passt, bitte neue wählen."
              />
            </EuField>
            <EuButton
              variant="danger"
              :disabled="!reason.trim() || busy === `decline-${r.id}`"
              @click="decline(r.id)"
            >
              Anfrage ablehnen
            </EuButton>
          </div>
        </li>
      </ul>
    </EuCard>

    <!-- Bestätigte Termine -->
    <EuCard aria-label="Bestätigte Termine">
      <EuCardHead>
        <EuLabel>BESTÄTIGTE TERMINE</EuLabel>
      </EuCardHead>
      <p
        v-if="!data.scheduled.length"
        class="m-0 px-5 py-4 text-[13px] text-ink-dim"
      >
        Keine anstehenden Termine.
      </p>
      <ul class="m-0 list-none p-0">
        <li
          v-for="r in data.scheduled"
          :key="r.id"
          class="flex flex-col gap-2 border-t border-line px-5 py-3 first:border-t-0"
          :data-testid="`interview-scheduled-${r.id}`"
        >
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="text-[14px]"><strong>{{ fmtSlot(r.at) }}</strong> · {{ r.name }}<br><span class="text-[12px] text-ink-muted">Prüfer: {{ r.mine ? 'du' : r.interviewer }}<template v-if="r.note"> · „{{ r.note }}“</template></span></span>
            <span class="flex flex-wrap gap-2">
              <EuButton
                size="s"
                :to="r.memberId
                  ? { path: `/portal/mitglieder/${r.memberId}`, query: { tab: 'notes', techcheck: '1' } }
                  : { path: '/portal/mitglieder', query: { neu: '1', discord: r.discordId, name: r.name, techcheck: '1' } }"
                :data-testid="`interview-techcheck-${r.id}`"
              >
                {{ r.memberId ? 'Techcheck erfassen' : 'Akte anlegen & Techcheck' }}
              </EuButton>
              <EuButton
                size="s"
                variant="danger"
                @click="openReason('cancel', r.id)"
              >
                Absagen …
              </EuButton>
            </span>
          </div>
          <div
            v-if="cancelFor === r.id"
            class="flex flex-wrap items-end gap-2"
          >
            <EuField
              label="Grund (geht an den Anwärter)"
              class="min-w-[260px] flex-1"
            >
              <EuInput
                v-model="reason"
                maxlength="500"
              />
            </EuField>
            <EuButton
              variant="danger"
              :disabled="!reason.trim() || busy === `cancel-${r.id}`"
              @click="cancel(r.id)"
            >
              Termin absagen
            </EuButton>
          </div>
        </li>
      </ul>
    </EuCard>

    <!-- Anwesenheit -->
    <EuCard aria-label="Meine Anwesenheit">
      <EuCardHead>
        <EuLabel>MEINE ANWESENHEIT</EuLabel>
        <span class="text-[12px] text-ink-muted">{{ data.slotMinutes }}-Minuten-Termine · {{ INTERVIEW_HORIZON_DAYS }} Tage im Voraus · mind. {{ INTERVIEW_LEAD_HOURS }} h Vorlauf</span>
      </EuCardHead>
      <div class="flex flex-col gap-4 px-5 py-4">
        <p class="m-0 text-[13px] text-ink-muted">
          Wann du für Kennenlernen und Techcheck auf dem TeamSpeak bist. Anwärter sehen nur die freien Zeiten, nicht wer sie anbietet.
        </p>
        <div class="flex flex-col gap-2">
          <div
            v-for="(r, i) in rows"
            :key="i"
            class="flex flex-wrap items-end gap-2"
            data-testid="availability-row"
          >
            <EuField
              label="Tag"
              size="s"
            >
              <EuInput
                v-model="r.weekday"
                as="select"
                size="s"
                @change="dirty = true"
              >
                <option
                  v-for="w in WEEKDAYS"
                  :key="w.day"
                  :value="w.day"
                >
                  {{ w.name }}
                </option>
              </EuInput>
            </EuField>
            <EuField
              label="Von"
              size="s"
            >
              <EuInput
                v-model="r.start"
                type="time"
                step="900"
                size="s"
                @input="dirty = true"
              />
            </EuField>
            <EuField
              label="Bis"
              size="s"
            >
              <EuInput
                v-model="r.end"
                type="time"
                step="900"
                size="s"
                @input="dirty = true"
              />
            </EuField>
            <EuButton
              variant="danger"
              size="icon"
              :aria-label="`Zeitfenster ${i + 1} entfernen`"
              title="Entfernen"
              @click="removeRow(i)"
            >
              ×
            </EuButton>
          </div>
          <p
            v-if="!rows.length"
            class="m-0 text-[13px] text-ink-dim"
          >
            Noch keine Zeiten eingetragen – Anwärter können dich nicht wählen.
          </p>
          <div>
            <EuButton
              size="s"
              @click="addRow"
            >
              + Zeitfenster
            </EuButton>
          </div>
        </div>

        <div class="flex flex-col gap-2">
          <EuLabel class="text-ink-muted">
            GESPERRTE TAGE (Z. B. URLAUB)
          </EuLabel>
          <div
            v-if="blocked.length"
            class="flex flex-wrap gap-2"
          >
            <EuChip
              v-for="day in blocked"
              :key="day"
              variant="muted"
            >
              {{ fmtDay(day) }}
              <button
                type="button"
                class="ml-1 cursor-pointer border-0 bg-transparent p-0 text-ink-muted"
                :aria-label="`Sperre am ${fmtDay(day)} aufheben`"
                @click="removeBlock(day)"
              >
                ×
              </button>
            </EuChip>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <EuInput
              v-model="newBlock"
              type="date"
              size="s"
              aria-label="Tag sperren"
            />
            <EuButton
              size="s"
              :disabled="!newBlock"
              @click="addBlock"
            >
              Tag sperren
            </EuButton>
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-3">
          <EuButton
            variant="primary"
            :disabled="busy === 'save'"
            @click="save"
          >
            Anwesenheit speichern
          </EuButton>
          <span
            v-if="dirty"
            class="text-[12px] text-warn-text"
          >Ungespeicherte Änderungen</span>
        </div>
      </div>
    </EuCard>

    <!-- Abgeschlossen -->
    <EuCard
      v-if="data.closed.length"
      aria-label="Abgelehnt oder abgesagt"
    >
      <EuCardHead>
        <EuLabel class="text-ink-muted">
          ABGELEHNT ODER ABGESAGT · LETZTE 14 TAGE
        </EuLabel>
      </EuCardHead>
      <ul class="m-0 list-none p-0">
        <li
          v-for="r in data.closed"
          :key="r.id"
          class="border-t border-line px-5 py-2.5 text-[13px] first:border-t-0"
        >
          <strong>{{ r.name }}</strong> · {{ r.status === 'declined' ? 'abgelehnt' : 'abgesagt' }} von {{ r.by }} · {{ fmtSlotDay(r.at) }}, {{ fmtSlotTime(r.at) }} Uhr<template v-if="r.reason">
            <br><span class="text-ink-muted">„{{ r.reason }}“</span>
          </template>
        </li>
      </ul>
    </EuCard>
  </div>
</template>
