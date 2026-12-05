<script setup lang="ts">
/*
 * Fehlen eines vergangenen Events (AA-19, AA-28): Liste mit Status; Zeus, Missionsbauer und „Events
 * nachbearbeiten“ stellen um, vermerken, tragen nach, löschen Fehleinträge oder buchen „doch teilgenommen“.
 * Offene Manöver-Abmeldungen bestätigen oder ablehnen (mit Begründung).
 */
import { apiError, fmtWhen } from '~/utils/format'

export interface AbsenceRow {
  memberId: number
  name: string
  status: string
  label: string
  kind: string
  info: string
  reason: string
  by: string
  at: string | Date
}
const props = defineProps<{
  operationId: number
  rows: AbsenceRow[]
  canEdit: boolean
  canDecide: boolean
  members: { id: number, callsign: string }[]
  participants: number[]
}>()
const emit = defineEmits<{ changed: [] }>()
const toast = useToast()

const busy = ref(false)
async function post(body: Record<string, unknown>, ok: string) {
  busy.value = true
  try {
    await $fetch(`/api/events/${props.operationId}/absence`, { method: 'POST', body })
    toast.add({ title: ok, color: 'success' })
    emit('changed')
    return true
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
    return false
  }
  finally {
    busy.value = false
  }
}

const count = computed(() => {
  const u = props.rows.filter(r => r.status === 'unexcused').length
  const o = props.rows.filter(r => r.status === 'open').length
  return `${u} unentschuldigt · ${props.rows.length - u - o} entschuldigt${o ? ` · ${o} offen` : ''}`
})
const variant = (s: string) => (s === 'unexcused' ? 'danger' : s === 'open' ? 'gold' : 'muted') as 'danger' | 'gold' | 'muted'

/* Ändern */
const ed = reactive<{ id: number | null, status: 'unexcused' | 'excused', why: string, delAsk: boolean }>({ id: null, status: 'unexcused', why: '', delAsk: false })
function edit(r: AbsenceRow) {
  Object.assign(ed, { id: r.memberId, status: r.status === 'excused' ? 'excused' : 'unexcused', why: r.reason, delAsk: false })
}
async function save() {
  if (ed.id && await post({ op: 'set', memberId: ed.id, status: ed.status, reason: ed.why }, 'Fehlen geändert')) ed.id = null
}
async function del() {
  if (!ed.id) return
  busy.value = true
  try {
    await $fetch(`/api/events/${props.operationId}/absence/${ed.id}`, { method: 'DELETE' })
    toast.add({ title: 'Fehlen gelöscht', color: 'success' })
    ed.id = null
    emit('changed')
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = false
  }
}
async function attended(r: AbsenceRow) {
  if (await post({ op: 'attended', memberId: r.memberId }, `${r.name}: Teilnahme gebucht`)) ed.id = null
}

/* Abmeldung entscheiden */
const rej = reactive<{ id: number | null, why: string, err: string }>({ id: null, why: '', err: '' })
async function reject() {
  if (!rej.why.trim()) {
    rej.err = 'Bitte eine Begründung angeben.'
    return
  }
  if (await post({ op: 'decide', memberId: rej.id, approve: false, reason: rej.why }, 'Abmeldung abgelehnt')) Object.assign(rej, { id: null, why: '', err: '' })
}

/* Nachtragen */
const add = reactive<{ memberId: number | '', status: 'unexcused' | 'excused', why: string, err: string }>({ memberId: '', status: 'unexcused', why: '', err: '' })
// Teilnehmer stehen mit drin: „Fehlen nachtragen“ trägt sie aus (geslottet, aber nicht erschienen)
const addOpts = computed(() => props.members.filter(m => !props.rows.some(r => r.memberId === m.id))
  .map(m => ({ ...m, attended: props.participants.includes(m.id) }))
  .sort((a, b) => Number(b.attended) - Number(a.attended) || a.callsign.localeCompare(b.callsign, 'de')))
async function addGo() {
  if (!add.memberId) {
    add.err = 'Mitglied wählen.'
    return
  }
  if (await post({ op: 'set', memberId: add.memberId, status: add.status, reason: add.why }, 'Fehlen nachgetragen')) Object.assign(add, { memberId: '', why: '', err: '' })
}
</script>

<template>
  <EuCard data-testid="event-absences">
    <template #head>
      <EuLabel>FEHLEN</EuLabel>
    </template>
    <template #aside>
      <span class="font-mono text-[11px] text-ink-muted">{{ count }}</span>
    </template>
    <div class="flex flex-col gap-3 p-5">
      <p
        v-if="!rows.length"
        class="m-0 text-[13px] text-ink-muted"
      >
        Kein Fehlen erfasst.
      </p>
      <ul class="m-0 flex list-none flex-col p-0">
        <li
          v-for="r in rows"
          :key="r.memberId"
          class="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-line py-2.5 last:border-b-0"
          :data-testid="`absence-${r.name}`"
        >
          <span class="min-w-0">
            <span class="text-[14px] font-semibold">{{ r.name }}</span> <span class="text-[12px] text-ink-muted">· {{ r.info }}</span>
            <template v-if="r.reason"><br><span class="text-[13px] text-ink-soft">„{{ r.reason }}“</span></template>
            <br><span class="text-[11px] text-ink-dim">{{ r.by ? `erfasst von ${r.by} · ` : '' }}{{ fmtWhen(r.at) }}</span>
          </span>
          <span class="flex flex-wrap items-center gap-2">
            <EuChip :variant="variant(r.status)">{{ r.label }}</EuChip>
            <template v-if="r.status === 'open' && canDecide">
              <EuButton
                size="s"
                variant="accent"
                :disabled="busy"
                @click="post({ op: 'decide', memberId: r.memberId, approve: true, reason: '' }, 'Abmeldung bestätigt')"
              >Abmeldung bestätigen</EuButton>
              <EuButton
                size="s"
                variant="danger"
                @click="Object.assign(rej, { id: r.memberId, why: '', err: '' })"
              >Ablehnen</EuButton>
            </template>
            <EuButton
              v-if="canEdit && r.status !== 'open' && ed.id !== r.memberId"
              size="s"
              :data-testid="`absence-edit-${r.name}`"
              @click="edit(r)"
            >Ändern</EuButton>
          </span>
          <div
            v-if="rej.id === r.memberId"
            class="flex w-full flex-wrap items-center gap-1.5"
          >
            <EuInput
              v-model="rej.why"
              size="s"
              placeholder="Begründung (Pflicht)"
              class="min-w-0 flex-1"
            />
            <EuButton
              size="s"
              variant="danger"
              @click="reject"
            >
              Ablehnen
            </EuButton>
            <EuButton
              size="s"
              variant="ghost"
              @click="rej.id = null"
            >
              Abbrechen
            </EuButton>
            <span
              v-if="rej.err"
              class="text-[12px] text-warn-text"
            >{{ rej.err }}</span>
          </div>
          <div
            v-if="ed.id === r.memberId"
            class="flex w-full flex-col gap-2"
          >
            <div class="flex flex-wrap items-center gap-1.5">
              <EuButton
                size="s"
                :aria-pressed="ed.status === 'unexcused'"
                @click="ed.status = 'unexcused'"
              >
                Unentschuldigt
              </EuButton>
              <EuButton
                size="s"
                :aria-pressed="ed.status === 'excused'"
                :data-testid="`absence-excused-${r.name}`"
                @click="ed.status = 'excused'"
              >
                Entschuldigt
              </EuButton>
              <EuInput
                v-model="ed.why"
                size="s"
                placeholder="Grund / Vermerk"
                class="min-w-40 flex-1"
                :data-testid="`absence-why-${r.name}`"
              />
              <EuButton
                size="s"
                variant="accent"
                :disabled="busy"
                :data-testid="`absence-save-${r.name}`"
                @click="save"
              >
                Speichern
              </EuButton>
              <EuButton
                size="s"
                variant="ghost"
                @click="ed.id = null"
              >
                Abbrechen
              </EuButton>
            </div>
            <div class="flex flex-wrap items-center gap-1.5">
              <EuButton
                size="s"
                :disabled="busy"
                :data-testid="`absence-attended-${r.name}`"
                @click="attended(r)"
              >
                Doch teilgenommen
              </EuButton>
              <EuButton
                v-if="!ed.delAsk"
                size="s"
                variant="danger"
                @click="ed.delAsk = true"
              >
                Fehlen löschen
              </EuButton>
              <template v-else>
                <span class="text-[13px] text-ink-soft">Nur für Fehleinträge. War {{ r.name }} dabei, nimm „Doch teilgenommen“ – das hebt das Fehlen auf und schreibt die Stunden gut.</span>
                <EuButton
                  size="s"
                  variant="danger"
                  :disabled="busy"
                  @click="del"
                >
                  Ja, löschen
                </EuButton>
                <EuButton
                  size="s"
                  variant="ghost"
                  @click="ed.delAsk = false"
                >
                  Nein
                </EuButton>
              </template>
            </div>
          </div>
        </li>
      </ul>
      <div
        v-if="canEdit"
        class="flex flex-wrap items-center gap-2 border-t border-line pt-3"
      >
        <EuLabel>FEHLEN NACHTRAGEN</EuLabel>
        <EuInput
          v-model="add.memberId"
          as="select"
          size="s"
          data-testid="absence-add-member"
        >
          <option value="">
            Mitglied wählen …
          </option>
          <option
            v-for="m in addOpts"
            :key="m.id"
            :value="m.id"
          >
            {{ m.attended ? `${m.callsign} (Teilnehmer – wird ausgetragen)` : m.callsign }}
          </option>
        </EuInput>
        <EuButton
          size="s"
          :aria-pressed="add.status === 'unexcused'"
          @click="add.status = 'unexcused'"
        >
          Unentschuldigt
        </EuButton>
        <EuButton
          size="s"
          :aria-pressed="add.status === 'excused'"
          @click="add.status = 'excused'"
        >
          Entschuldigt
        </EuButton>
        <EuInput
          v-model="add.why"
          size="s"
          placeholder="Grund / Vermerk"
        />
        <EuButton
          size="s"
          variant="accent"
          :disabled="busy"
          data-testid="absence-add"
          @click="addGo"
        >
          Nachtragen
        </EuButton>
        <span
          v-if="add.err"
          class="text-[12px] text-warn-text"
        >{{ add.err }}</span>
        <span class="w-full text-[11px] text-ink-dim">Jede Änderung steht im Änderungsprotokoll des Events. Unentschuldigtes Fehlen erscheint in der Personalakte. Gründe zu Manöver-Abmeldungen sehen nur Berechtigte.</span>
      </div>
    </div>
  </EuCard>
</template>
