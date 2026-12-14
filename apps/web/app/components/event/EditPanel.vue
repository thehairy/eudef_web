<script setup lang="ts">
/*
 * Event nachbearbeiten (AA-24, AA-15, AD-26): Missionszeit, Faktor, Offduty werten, zusätzliche Ausbildungszeit,
 * Teilnehmer mit Slot (archivierte Besetzung, auch neuer Slot in einer Gruppe) bzw. Rolle, Bereich und Kommen/Gehen,
 * Nachtragen und Austragen, „Beförderungen & Hinweise“.
 * Stunden und Personalakten werden serverseitig mitkorrigiert; jede Änderung steht im Änderungsprotokoll (AA-25).
 */
import { aarCredit, type EventType, factorValid, fmtHours, partCredit } from '@eudef/domain'
import { apiError } from '~/utils/format'

export interface EditData {
  start: string
  end: string
  factor: string
  offDutyCounted: boolean
  canOffDuty: boolean
  extraTraining: { areaId: number, hours: number }[]
  notes: string
  rows: { memberId: number, name: string, roleId: number | null, role: string, areaId: number, from: string, to: string, credit: number }[]
  members: { id: number, callsign: string }[]
  roles: { id: number, name: string, areaId: number }[]
  areas: { id: number, code: string, name: string }[]
  /** Archivierte Besetzung (leer ohne AAR) */
  slots?: { id: number, group: number, groupName: string, roleId: number | null, role: string, areaId: number | null, memberId: number | null, noShowName: string, other: string }[]
}
const props = defineProps<{ operationId: number, type: EventType, data: EditData, credit0: number }>()
const emit = defineEmits<{ saved: [], cancel: [] }>()
const toast = useToast()

/* Slotwahl: „s:<id>“ Slot der Besetzung, „n:<Gruppe>“ neuer Slot in der Gruppe, „“ ohne Slot */
const slotList = computed(() => props.data.slots ?? [])
function slotOf(memberId: number) {
  const x = (props.data.slots ?? []).find(y => y.memberId === memberId)
  return x ? `s:${x.id}` : ''
}
const groups = computed(() => {
  const out: { group: number, name: string, slots: NonNullable<EditData['slots']> }[] = []
  for (const x of slotList.value) {
    let g = out.find(y => y.group === x.group)
    if (!g) out.push(g = { group: x.group, name: x.groupName, slots: [] })
    g.slots.push(x)
  }
  return out
})
const takenBy = (id: number, me: number) => e.rows.find(r => !r.removed && r.memberId !== me && r.slot === `s:${id}`)?.name ?? ''
function slotText(x: NonNullable<EditData['slots']>[number], me: number) {
  const by = takenBy(x.id, me)
  if (by) return `${x.role} · ${by}`
  if (x.other) return `${x.role} · ${x.other}`
  if (x.noShowName) return `${x.role} · statt ${x.noShowName} (fehlte)`
  return `${x.role} · frei`
}
const slotBlocked = (x: NonNullable<EditData['slots']>[number], me: number) => !!takenBy(x.id, me) || !!x.other
const fromSlot = (key: string) => key.startsWith('s:') ? slotList.value.find(x => x.id === Number(key.slice(2))) : undefined
function setSlot(r: (typeof e.rows)[number], key: string) {
  r.slot = key
  const x = fromSlot(key)
  if (!x) return
  r.role = x.role
  r.roleId = x.roleId ?? ''
  r.areaId = x.areaId ?? props.data.roles.find(ro => ro.id === x.roleId)?.areaId ?? r.areaId
}
const slotBody = (key: string) => key.startsWith('s:') ? { id: Number(key.slice(2)) } : key.startsWith('n:') ? { group: Number(key.slice(2)) } : null

const e = reactive({
  start: props.data.start,
  end: props.data.end,
  factor: props.data.factor,
  offDutyCounted: props.data.offDutyCounted,
  extra: props.data.extraTraining.map(q => ({ ...q })),
  notes: props.data.notes,
  rows: props.data.rows.map(r => ({ ...r, roleId: r.roleId ?? ('' as number | ''), slot: slotOf(r.memberId), removed: false, orig: true, absent: '' as '' | 'unexcused' | 'excused', why: '' })),
})
const isOd = computed(() => props.type === 'off_duty')
const c = computed(() => aarCredit(props.type, e.start, e.end, e.factor, e.offDutyCounted))
const rowCredit = (r: { from: string, to: string }) => (props.type === 'training' ? 0 : (r.from || r.to) ? partCredit(e.start, e.end, r.from, r.to, c.value.factor) : c.value.operationCredit)
const active = computed(() => e.rows.filter(r => !r.removed))
const removed = computed(() => e.rows.filter(r => r.removed && r.orig))
const areaName = (id: number) => props.data.areas.find(a => a.id === id)?.name ?? '—'

function setRole(r: (typeof e.rows)[number], v: number | '') {
  r.roleId = v
  const ro = props.data.roles.find(x => x.id === v)
  if (ro) {
    r.role = ro.name
    r.areaId = ro.areaId
  }
}

/* Austragen: Nachgetragene fallen ganz weg, bisherige Teilnehmer stehen unter „Ausgetragen“ (wahlweise als fehlend) */
function removeRow(r: (typeof e.rows)[number]) {
  if (r.orig) r.removed = true
  else e.rows.splice(e.rows.indexOf(r), 1)
}

/* Nachtragen */
const add = reactive<{ memberId: number | '', slot: string, roleId: number | '', areaId: number | '', err: string }>({ memberId: '', slot: '', roleId: '', areaId: '', err: '' })
const addOpts = computed(() => props.data.members.filter(m => !e.rows.some(r => r.memberId === m.id)))
function addRow() {
  const m = props.data.members.find(x => x.id === add.memberId)
  const x = fromSlot(add.slot)
  const ro = props.data.roles.find(y => y.id === (x ? x.roleId : add.roleId))
  if (!m || (!x && !ro)) {
    add.err = slotList.value.length ? 'Mitglied und Slot (oder Rolle) wählen.' : 'Mitglied und Rolle wählen.'
    return
  }
  e.rows.push({
    memberId: m.id, name: m.callsign, roleId: ro?.id ?? '', role: x ? x.role : ro!.name, areaId: add.areaId || x?.areaId || ro!.areaId,
    from: '', to: '', credit: 0, slot: add.slot, removed: false, orig: false, absent: '', why: '',
  })
  Object.assign(add, { memberId: '', slot: '', roleId: '', areaId: '', err: '' })
}

/* Zusätzliche Ausbildungszeit */
const mx = reactive<{ areaId: number | '', hours: string, err: string }>({ areaId: '', hours: '', err: '' })
function addMx() {
  const h = Number.parseFloat(mx.hours.replace(',', '.'))
  if (!mx.areaId || !(h > 0) || h > 100) {
    mx.err = 'Bereich wählen und Stunden über 0 eintragen.'
    return
  }
  e.extra.push({ areaId: mx.areaId, hours: Math.round(h * 100) / 100 })
  Object.assign(mx, { areaId: '', hours: '', err: '' })
}

const busy = ref(false)
async function save() {
  busy.value = true
  try {
    const res = await $fetch<{ changes: number }>(`/api/events/${props.operationId}/edit`, {
      method: 'POST',
      body: {
        start: e.start,
        end: e.end,
        factor: e.factor,
        offDutyCounted: e.offDutyCounted,
        extraTraining: e.extra,
        notes: e.notes,
        rows: active.value.map(r => ({ memberId: r.memberId, roleId: r.roleId || null, role: r.role, areaId: r.areaId, from: r.from, to: r.to, ...(slotList.value.length ? { slot: slotBody(r.slot) } : {}) })),
        absences: removed.value.filter(r => r.orig && r.absent).map(r => ({ memberId: r.memberId, status: r.absent, reason: r.why })),
      },
    })
    toast.add({ title: res.changes ? 'Änderungen übernommen' : 'Keine Änderungen', color: 'success' })
    emit('saved')
  }
  catch (err) {
    toast.add({ title: apiError(err).message, color: 'error' })
  }
  finally {
    busy.value = false
  }
}
</script>

<template>
  <section
    class="rounded-md border border-accent bg-surface-200"
    data-testid="event-edit"
  >
    <div class="flex flex-wrap items-center justify-between gap-2.5 border-b border-line px-5 py-3.5">
      <EuLabel>EVENT NACHBEARBEITEN · KOMPANIEFÜHRUNG</EuLabel>
      <span class="flex gap-2">
        <EuButton
          size="s"
          variant="ghost"
          @click="emit('cancel')"
        >Abbrechen</EuButton>
        <EuButton
          size="s"
          variant="primary"
          :disabled="busy"
          data-testid="event-edit-save"
          @click="save"
        >Änderungen übernehmen</EuButton>
      </span>
    </div>
    <div class="grid grid-cols-[minmax(0,1fr)] gap-6 p-5 xl:grid-cols-[360px_minmax(0,1fr)]">
      <div class="flex flex-col gap-4">
        <div class="flex flex-col gap-2.5">
          <span class="text-[14px] font-semibold">Missionszeit & Gutschrift</span>
          <div
            v-if="isOd"
            class="flex flex-col gap-2"
          >
            <EuButton
              v-if="data.canOffDuty"
              size="s"
              class="self-start"
              :aria-pressed="e.offDutyCounted"
              data-testid="event-edit-offduty"
              @click="e.offDutyCounted = !e.offDutyCounted"
            >
              <EuGlyph
                v-if="e.offDutyCounted"
                name="check"
                class="mr-1"
              />{{ e.offDutyCounted ? 'Offduty-Zeiten werden gewertet' : 'Offduty-Zeiten werten' }}
            </EuButton>
            <span class="text-[13px] text-ink-soft">{{ e.offDutyCounted ? 'Die Missionszeit wird allen Teilnehmern als Einsatzzeit gutgeschrieben.' : 'Offduty: keine Zeiten gutgeschrieben.' }}</span>
            <span
              v-if="!data.canOffDuty"
              class="text-[12px] text-ink-dim"
            >Freigeben kann nur, wer „Offduty-Zeiten werten“ hat.</span>
          </div>
          <div class="flex flex-wrap items-end gap-2.5">
            <EuField label="Beginn">
              <EuInput
                v-model="e.start"
                type="time"
                data-testid="event-edit-start"
              />
            </EuField>
            <EuField label="Ende">
              <EuInput
                v-model="e.end"
                type="time"
                data-testid="event-edit-end"
              />
            </EuField>
            <EuField
              v-if="!isOd || e.offDutyCounted"
              label="Faktor"
            >
              <EuInput
                v-model="e.factor"
                inputmode="decimal"
                class="w-20 font-mono"
                data-testid="event-edit-factor"
              />
            </EuField>
          </div>
          <div
            v-if="!isOd || e.offDutyCounted"
            class="flex gap-1.5"
          >
            <EuButton
              v-for="fv in ['1', '1,5', '2']"
              :key="fv"
              size="s"
              :aria-pressed="e.factor === fv"
              @click="e.factor = fv"
            >
              × {{ fv }}
            </EuButton>
          </div>
          <p
            v-if="!factorValid(e.factor)"
            class="m-0 text-[13px] text-warn-text"
          >
            Faktor ungültig – es wird 1 verwendet.
          </p>
          <div
            v-if="type === 'drill' || type === 'training'"
            class="flex flex-col gap-2"
          >
            <span class="text-[13px] text-ink-soft">Zusätzliche Ausbildungszeit für alle Teilnehmer:</span>
            <span
              v-if="e.extra.length"
              class="flex flex-wrap gap-1.5"
            >
              <EuChip
                v-for="(q, i) in e.extra"
                :key="i"
                variant="gold"
              >
                {{ fmtHours(q.hours) }} {{ areaName(q.areaId) }}
                <button
                  type="button"
                  class="cursor-pointer border-0 bg-transparent p-0 text-danger-text"
                  :aria-label="`${areaName(q.areaId)} entfernen`"
                  @click="e.extra.splice(i, 1)"
                >×</button>
              </EuChip>
            </span>
            <div class="flex flex-wrap items-end gap-2">
              <EuInput
                v-model="mx.areaId"
                as="select"
                size="s"
                aria-label="Bereich"
              >
                <option value="">
                  Bereich …
                </option>
                <option
                  v-for="a in data.areas"
                  :key="a.id"
                  :value="a.id"
                >
                  {{ a.name }}
                </option>
              </EuInput>
              <EuInput
                v-model="mx.hours"
                size="s"
                inputmode="decimal"
                class="w-20"
                placeholder="z. B. 1,5"
                aria-label="Stunden"
              />
              <EuButton
                size="s"
                @click="addMx"
              >
                + Ausbildungszeit
              </EuButton>
            </div>
            <span
              v-if="mx.err"
              class="text-[12px] text-warn-text"
            >{{ mx.err }}</span>
          </div>
          <p class="m-0 text-[13px] text-ink-muted">
            {{ type === 'training' ? 'Ausbildungszeit' : 'Einsatzzeit' }} pro Teilnehmer: <strong
              class="text-ink"
              data-testid="event-edit-credit"
            >{{ fmtHours(c.credit) }}</strong> <span>(bisher {{ fmtHours(credit0) }})</span>
          </p>
          <p class="m-0 text-[12px] text-ink-muted">
            Wer nur teilweise da war: in der Teilnehmerliste „kam – ging“ eintragen, dann zählt nur diese Zeit.
          </p>
        </div>
        <EuField label="Beförderungen & Hinweise (eine Zeile pro Eintrag)">
          <EuInput
            v-model="e.notes"
            as="textarea"
            rows="4"
          />
        </EuField>
      </div>

      <div class="flex min-w-0 flex-col gap-2.5">
        <span class="text-[14px] font-semibold">Teilnehmer <span class="text-ink-muted">· {{ active.length }}</span></span>
        <!-- relative: sonst hängt das sr-only der Spalte „Aktion“ außerhalb des Scrollbereichs und das Handy zoomt die Seite heraus -->
        <div class="relative overflow-x-auto">
          <table class="w-full border-collapse text-[13px]">
            <thead>
              <tr class="text-left font-mono text-[10px] tracking-[0.08em] text-ink-muted">
                <th
                  scope="col"
                  class="py-1.5 pr-2 font-medium"
                >
                  NAME
                </th>
                <th
                  scope="col"
                  class="py-1.5 pr-2 font-medium"
                >
                  {{ slotList.length ? 'SLOT / ROLLE' : 'ROLLE' }}
                </th>
                <th
                  scope="col"
                  class="py-1.5 pr-2 font-medium"
                >
                  BEREICH (STUNDEN)
                </th>
                <th
                  scope="col"
                  class="py-1.5 pr-2 font-medium"
                >
                  ANWESEND (KAM – GING)
                </th>
                <th
                  scope="col"
                  class="py-1.5 pr-2 font-medium"
                >
                  ZEIT
                </th>
                <th
                  scope="col"
                  class="py-1.5 font-medium"
                >
                  <span class="sr-only">Aktion</span>
                </th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="r in active"
                :key="r.memberId"
                class="border-t border-line"
                :data-testid="`edit-row-${r.name}`"
              >
                <td class="py-1.5 pr-2 font-semibold">
                  {{ r.name }}
                </td>
                <td class="py-1.5 pr-2">
                  <div class="flex flex-col gap-1">
                    <EuInput
                      v-if="slotList.length"
                      :model-value="r.slot"
                      as="select"
                      size="s"
                      :aria-label="`Slot von ${r.name}`"
                      class="max-w-64"
                      :data-testid="`edit-slot-${r.name}`"
                      @update:model-value="(v: unknown) => setSlot(r, String(v ?? ''))"
                    >
                      <option value="">
                        ohne Slot
                      </option>
                      <optgroup
                        v-for="g in groups"
                        :key="g.group"
                        :label="g.name"
                      >
                        <option
                          v-for="x in g.slots"
                          :key="x.id"
                          :value="`s:${x.id}`"
                          :disabled="slotBlocked(x, r.memberId)"
                        >
                          {{ g.name }} – {{ slotText(x, r.memberId) }}
                        </option>
                        <option :value="`n:${g.group}`">
                          {{ g.name }} – + neuer Slot
                        </option>
                      </optgroup>
                    </EuInput>
                    <EuInput
                      v-if="!r.slot.startsWith('s:')"
                      :model-value="r.roleId"
                      as="select"
                      size="s"
                      :aria-label="`Rolle von ${r.name}`"
                      @update:model-value="(v: unknown) => setRole(r, v as number | '')"
                    >
                      <option
                        v-if="!r.roleId"
                        value=""
                      >
                        {{ r.role }}
                      </option>
                      <option
                        v-for="ro in data.roles"
                        :key="ro.id"
                        :value="ro.id"
                      >
                        {{ ro.name }}
                      </option>
                    </EuInput>
                  </div>
                </td>
                <td class="py-1.5 pr-2">
                  <EuInput
                    v-model="r.areaId"
                    as="select"
                    size="s"
                    :aria-label="`Bereich von ${r.name}`"
                    :data-testid="`edit-area-${r.name}`"
                  >
                    <option
                      v-for="a in data.areas"
                      :key="a.id"
                      :value="a.id"
                    >
                      {{ a.name }}
                    </option>
                  </EuInput>
                </td>
                <td class="whitespace-nowrap py-1.5 pr-2">
                  <EuInput
                    v-model="r.from"
                    type="time"
                    size="s"
                    :title="`leer = ab ${e.start}`"
                    :aria-label="`${r.name} kam`"
                    :data-testid="`edit-from-${r.name}`"
                  /> –
                  <EuInput
                    v-model="r.to"
                    type="time"
                    size="s"
                    :title="`leer = bis ${e.end}`"
                    :aria-label="`${r.name} ging`"
                  />
                </td>
                <td class="py-1.5 pr-2 font-mono">
                  {{ fmtHours(rowCredit(r)) }}
                </td>
                <td class="py-1.5">
                  <button
                    type="button"
                    class="cursor-pointer border-0 bg-transparent text-[16px] text-danger-text"
                    :title="`${r.name} austragen`"
                    :aria-label="`${r.name} austragen`"
                    :data-testid="`edit-remove-${r.name}`"
                    @click="removeRow(r)"
                  >
                    ×
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div
          v-if="removed.length"
          class="flex flex-col gap-2 rounded-md border border-line p-3"
          data-testid="edit-removed"
        >
          <span class="text-[13px] text-danger-text">Ausgetragen – keine Einsatzzeit. Wer geslottet war und nicht erschienen ist, als fehlend markieren:</span>
          <div
            v-for="r in removed"
            :key="r.memberId"
            class="flex flex-wrap items-center gap-2"
            :data-testid="`edit-removed-${r.name}`"
          >
            <span class="min-w-28 text-[13px] font-semibold">{{ r.name }}</span>
            <EuInput
              v-model="r.absent"
              as="select"
              size="s"
              :aria-label="`${r.name}: fehlte?`"
              :data-testid="`edit-absent-${r.name}`"
            >
              <option value="">
                nur austragen
              </option>
              <option value="unexcused">
                fehlte unentschuldigt
              </option>
              <option value="excused">
                fehlte entschuldigt
              </option>
            </EuInput>
            <EuInput
              v-if="r.absent"
              v-model="r.why"
              size="s"
              class="min-w-48 flex-1"
              maxlength="512"
              placeholder="Vermerk (optional)"
              :aria-label="`Vermerk zum Fehlen von ${r.name}`"
            />
            <EuButton
              size="s"
              variant="ghost"
              title="Wieder eintragen"
              @click="r.removed = false; r.absent = ''; r.why = ''"
            >
              <EuGlyph name="undo" /> wieder eintragen
            </EuButton>
          </div>
        </div>
        <div class="flex flex-wrap items-end gap-2">
          <EuField
            label="Nachtragen"
            size="s"
          >
            <EuInput
              v-model="add.memberId"
              as="select"
              size="s"
              data-testid="edit-add-member"
            >
              <option value="">
                Mitglied wählen …
              </option>
              <option
                v-for="m in addOpts"
                :key="m.id"
                :value="m.id"
              >
                {{ m.callsign }}
              </option>
            </EuInput>
          </EuField>
          <EuField
            v-if="slotList.length"
            label="Slot"
            size="s"
          >
            <EuInput
              v-model="add.slot"
              as="select"
              size="s"
              data-testid="edit-add-slot"
            >
              <option value="">
                ohne Slot
              </option>
              <optgroup
                v-for="g in groups"
                :key="g.group"
                :label="g.name"
              >
                <option
                  v-for="x in g.slots"
                  :key="x.id"
                  :value="`s:${x.id}`"
                  :disabled="slotBlocked(x, 0)"
                >
                  {{ g.name }} – {{ slotText(x, 0) }}
                </option>
                <option :value="`n:${g.group}`">
                  {{ g.name }} – + neuer Slot
                </option>
              </optgroup>
            </EuInput>
          </EuField>
          <EuField
            v-if="!add.slot.startsWith('s:')"
            label="Rolle"
            size="s"
          >
            <EuInput
              v-model="add.roleId"
              as="select"
              size="s"
              data-testid="edit-add-role"
            >
              <option value="">
                Rolle wählen …
              </option>
              <option
                v-for="ro in data.roles"
                :key="ro.id"
                :value="ro.id"
              >
                {{ ro.name }}
              </option>
            </EuInput>
          </EuField>
          <EuField
            label="Bereich"
            size="s"
          >
            <EuInput
              v-model="add.areaId"
              as="select"
              size="s"
            >
              <option value="">
                aus der Rolle
              </option>
              <option
                v-for="a in data.areas"
                :key="a.id"
                :value="a.id"
              >
                {{ a.name }}
              </option>
            </EuInput>
          </EuField>
          <EuButton
            size="s"
            data-testid="edit-add"
            @click="addRow"
          >
            + Nachtragen
          </EuButton>
          <span
            v-if="add.err"
            class="text-[12px] text-warn-text"
          >{{ add.err }}</span>
        </div>
      </div>
    </div>
  </section>
</template>
