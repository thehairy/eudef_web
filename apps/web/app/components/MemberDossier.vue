<script setup lang="ts">
/*
 * Dossier einer Person (04 Profil / Dossier, DO-01 ff.). Der Server liefert nur, was der Betrachter sehen darf;
 * die Reiter folgen denselben Regeln (dossierAccess in @eudef/domain).
 */
import { postRequirementIssues } from '@eudef/domain'
import { apiError, fmtDay, fmtWhen } from '~/utils/format'

const props = defineProps<{ memberId: number }>()
const toast = useToast()
const { data, refresh, error } = await useFetch(() => `/api/members/${props.memberId}`)

const TAB_LABELS = { ov: 'Übersicht', ops: 'Einsätze', fb: 'Feedback', akte: 'Dienstakte', qual: 'Qualifikationen & Slots', notes: 'Interne Notizen', adm: 'Verwaltung' } as const
type Tab = keyof typeof TAB_LABELS
const tab = ref<Tab>('ov')
watch(() => props.memberId, () => (tab.value = 'ov'))

const d = computed(() => data.value)
const busy = ref<string | null>(null)
async function act(key: string, fn: () => Promise<unknown>, done?: string) {
  busy.value = key
  try {
    await fn()
    if (done) toast.add({ title: done, color: 'success' })
    await refresh()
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

const TYPE_LABEL: Record<string, string> = { main_event: 'Hauptevent', off_duty: 'Offduty', drill: 'Manöver', training: 'Ausbildung' }
const maxActivity = computed(() => Math.max(1, ...(d.value?.overview.activity.map(a => a.count) ?? [0])))
const monthLabel = (m: string) => new Intl.DateTimeFormat('de-DE', { month: 'short' }).format(new Date(`${m}-15T12:00:00Z`))
const leaveText = (l: { fromOn: string | null, toOn: string | null }) =>
  l.fromOn && l.toOn ? `${fmtDay(l.fromOn)} – ${fmtDay(l.toOn)}` : l.fromOn ? `ab ${fmtDay(l.fromOn)} (bis auf Weiteres)` : 'laufend'
const LEAVE_STATUS: Record<string, string> = { pending: 'offen', approved: 'bestätigt', rejected: 'abgelehnt' }

/* Urlaub beantragen (eigenes Profil, MG-06) */
const leaveForm = reactive({ fromOn: '', toOn: '', reason: '' })
const leaveError = ref('')
async function requestLeave() {
  leaveError.value = ''
  busy.value = 'leave'
  try {
    await $fetch('/api/leave', { method: 'POST', body: { fromOn: leaveForm.fromOn || null, toOn: leaveForm.toOn || null, reason: leaveForm.reason } })
    Object.assign(leaveForm, { fromOn: '', toOn: '', reason: '' })
    toast.add({ title: 'Urlaub beantragt.', color: 'success' })
    await refresh()
  }
  catch (e) {
    leaveError.value = apiError(e).message
  }
  finally {
    busy.value = null
  }
}

/* Aufnahme (MG-08, MG-09) */
const toggleStep = (stepId: number, done: boolean) => act(`step-${stepId}`, () => $fetch(`/api/members/${props.memberId}/onboarding`, { method: 'POST', body: { stepId, done } }))
const takeOver = () => act('takeover', () => $fetch(`/api/members/${props.memberId}/takeover`, { method: 'POST' }), 'In die Mannschaft übernommen.')

/* Notizen (DO-09) */
const noteText = ref('')
async function addNote() {
  if (await act('note', () => $fetch(`/api/members/${props.memberId}/notes`, { method: 'POST', body: { text: noteText.value } }), 'Notiz gespeichert.')) noteText.value = ''
}
const deleteNote = (id: number) => act(`note-${id}`, () => $fetch(`/api/members/${props.memberId}/notes/${id}`, { method: 'DELETE' }))

/* Verwaltung: Laufbahn, Dienstposten, OE (DO-16, DO-23) */
const assign = reactive({ careerId: '', orgUnitId: '', postIds: [] as number[], date: '', note: '' })
const confirmIssues = ref<string[] | null>(null)
watch(() => d.value?.admin, (a) => {
  if (!a) return
  Object.assign(assign, { careerId: String(a.careerId ?? ''), orgUnitId: String(a.orgUnitId ?? ''), postIds: [...a.postIds], date: '', note: '' })
  confirmIssues.value = null
}, { immediate: true })
const careerName = computed(() => d.value?.admin?.careers.find(c => String(c.id) === assign.careerId)?.name ?? null)
function postIssues(p: { minRank: { key: number, name: string } | null, careers: string[] }) {
  return postRequirementIssues(p, { rankKey: d.value?.admin?.rankKey ?? -1, career: careerName.value })
}
function togglePost(id: number) {
  assign.postIds = assign.postIds.includes(id) ? assign.postIds.filter(x => x !== id) : [...assign.postIds, id]
  confirmIssues.value = null
}
async function saveAssignment(confirm = false) {
  busy.value = 'assign'
  try {
    const res = await $fetch(`/api/members/${props.memberId}/assignment`, {
      method: 'POST',
      body: { careerId: Number(assign.careerId), orgUnitId: assign.orgUnitId ? Number(assign.orgUnitId) : null, postIds: assign.postIds, date: assign.date || null, note: assign.note, confirm },
    })
    confirmIssues.value = null
    toast.add({ title: res.changed ? 'Gespeichert und in der Dienstakte eingetragen.' : 'Keine Änderung.', color: 'success' })
    await refresh()
  }
  catch (e) {
    const err = apiError(e)
    if (err.status === 409 && err.confirm) confirmIssues.value = err.confirm
    else toast.add({ title: err.message, color: 'error' })
  }
  finally {
    busy.value = null
  }
}

/* Slotfreigaben (DO-17): – keine, 2 ab 2nd UP, 1 ab 1st UP, X frei, N verboten */
const LEVELS = [
  { value: null, label: '–', title: 'Keine Freigabe (nur durch den Zeus slotbar)' },
  { value: '2', label: '2', title: 'Ab 2nd UP' },
  { value: '1', label: '1', title: 'Ab 1st UP' },
  { value: 'X', label: 'X', title: 'Frei' },
  { value: 'N', label: 'N', title: 'Verboten' },
] as const
const setUnlock = (roleId: number, level: string | null) =>
  act(`unlock-${roleId}`, () => $fetch(`/api/members/${props.memberId}/unlock`, { method: 'POST', body: { roleId, level } }))
const levelClass = (level: string | null, active: boolean) => {
  if (!active) return 'text-ink-dim hover:bg-surface-300'
  if (level === 'X') return 'bg-ok-text/15 text-ok-text'
  if (level === 'N') return 'bg-danger-soft text-danger-text'
  if (level) return 'bg-warn-soft text-warn-text'
  return 'bg-surface-300 text-ink'
}

/* Discord (DO-22) */
const discordId = ref('')
async function linkDiscord() {
  if (await act('discord', () => $fetch(`/api/members/${props.memberId}/discord`, { method: 'POST', body: { discordId: discordId.value } }), 'Discord-ID eingetragen.')) discordId.value = ''
}
const unlinkDiscord = () => act('discord', () => $fetch(`/api/members/${props.memberId}/discord`, { method: 'DELETE' }), 'Discord-Verbindung getrennt.')

const laterBlocks = computed(() => {
  const c = d.value?.access.can
  if (!c) return []
  return [c.rank && 'Rang & Beförderung', c.hours && 'Zeiten', c.records && 'Akteneinträge', c.sanction && 'Sanktionen'].filter(Boolean) as string[]
})
</script>

<template>
  <div
    v-if="error"
    class="eu-card p-6 text-ink-muted"
  >
    Dieses Dossier gibt es nicht.
  </div>
  <div
    v-else-if="d"
    class="flex flex-col gap-6"
    data-testid="dossier"
  >
    <!-- Kopf (DO-02) -->
    <section class="eu-card flex flex-wrap items-start gap-6 p-6">
      <img
        v-if="d.header.rank?.insignia"
        :src="d.header.rank.insignia"
        alt=""
        width="72"
        height="72"
        class="shrink-0 object-contain"
      >
      <div class="flex min-w-0 flex-1 flex-col gap-2">
        <p class="type-label text-ink-dim">
          {{ d.access.self ? '04 · MEIN PROFIL' : 'DOSSIER' }}
        </p>
        <h1
          class="type-heading-xl uppercase"
          data-testid="dossier-callsign"
        >
          {{ d.header.callsign }}
        </h1>
        <div class="flex flex-wrap items-center gap-x-4 gap-y-1 type-body-s text-ink-soft">
          <RankTag :rank="d.header.rank" />
          <StatusTag :status="d.header.status" />
          <span>{{ d.header.career ?? '–' }}</span>
          <OeTag :unit="d.header.orgUnit" />
          <span
            v-if="d.header.isSuperuser"
            class="type-tag text-gold-text"
          >Superuser</span>
        </div>
        <p
          class="type-body-s text-ink-muted"
          data-testid="dossier-posts"
        >
          {{ d.header.posts.length ? d.header.posts.join(' · ') : 'Kein Dienstposten' }}
        </p>
      </div>
      <dl class="grid grid-cols-[auto_auto] gap-x-6 gap-y-1 type-body-s">
        <dt class="text-ink-muted">
          Eintritt
        </dt>
        <dd class="type-data">
          {{ fmtDay(d.header.joinedOn) }}
        </dd>
        <dt class="text-ink-muted">
          Erster Einsatz
        </dt>
        <dd class="type-data">
          {{ fmtDay(d.header.firstOperationOn) }}
        </dd>
        <dt class="text-ink-muted">
          Letzte Beförderung
        </dt>
        <dd class="type-data">
          {{ fmtDay(d.header.lastPromotionOn) }}
        </dd>
        <dt class="text-ink-muted">
          Zuletzt aktiv
        </dt>
        <dd class="type-data">
          {{ fmtDay(d.header.lastActiveOn) }}
        </dd>
        <dt class="text-ink-muted">
          Nächster Rang
        </dt>
        <dd>{{ d.header.nextRank?.name ?? '–' }}</dd>
      </dl>
      <p
        v-if="d.header.dischargedOn"
        class="w-full rounded-md border border-danger-line bg-danger-soft px-4 py-3 type-body-s text-danger-text"
      >
        Entlassen am {{ fmtDay(d.header.dischargedOn) }}<span v-if="d.header.dischargeReason">: {{ d.header.dischargeReason }}</span>.
      </p>
    </section>

    <!-- Reiter -->
    <nav
      class="flex flex-wrap gap-1 border-b border-line"
      aria-label="Reiter"
    >
      <button
        v-for="t in d.access.tabs"
        :key="t"
        type="button"
        class="-mb-px border-b-2 px-3 py-2 type-body-s"
        :class="tab === t ? 'border-accent text-ink' : 'border-transparent text-ink-soft hover:text-ink'"
        :aria-current="tab === t ? 'page' : undefined"
        :data-testid="`tab-${t}`"
        @click="tab = t"
      >
        {{ TAB_LABELS[t] }}
      </button>
    </nav>

    <!-- Übersicht (DO-04) -->
    <div
      v-if="tab === 'ov'"
      class="flex flex-wrap gap-6"
    >
      <section class="eu-card flex min-w-0 flex-[2_1_420px] flex-col gap-3 p-5">
        <p class="type-label text-ink-dim">
          AKTIVITÄT · EINSÄTZE PRO MONAT
        </p>
        <div
          class="flex h-28 items-end gap-1.5"
          role="img"
          :aria-label="d.overview.activity.map(a => `${monthLabel(a.month)}: ${a.count}`).join(', ')"
        >
          <div
            v-for="a in d.overview.activity"
            :key="a.month"
            class="flex flex-1 flex-col items-center gap-1"
          >
            <span class="type-data text-ink-dim">{{ a.count || '' }}</span>
            <div
              class="w-full rounded-xs bg-accent"
              :style="{ height: `${Math.max(2, (a.count / maxActivity) * 72)}px`, opacity: a.count ? 1 : 0.25 }"
            />
            <span class="type-caption text-ink-dim">{{ monthLabel(a.month) }}</span>
          </div>
        </div>
        <p class="type-label mt-2 text-ink-dim">
          LETZTE EINSÄTZE
        </p>
        <p
          v-if="!d.overview.recentOps.length"
          class="type-body-s text-ink-dim"
        >
          Noch keine Einsätze erfasst.
        </p>
        <ul class="flex flex-col divide-y divide-line">
          <li
            v-for="o in d.overview.recentOps"
            :key="o.id"
            class="flex justify-between gap-3 py-2 type-body-s"
          >
            <span><span class="type-data text-ink-muted">{{ fmtDay(o.date) }}</span> · {{ o.title }}</span>
            <span class="text-ink-muted">{{ o.role ?? '–' }}</span>
          </li>
        </ul>
      </section>

      <div class="flex min-w-0 flex-[1_1_320px] flex-col gap-6">
        <!-- Aufnahme-Checkliste -->
        <section
          v-if="d.overview.onboarding"
          class="eu-card flex flex-col gap-3 p-5"
          data-testid="onboarding"
        >
          <p class="type-label text-ink-dim">
            AUFNAHME · {{ d.overview.onboarding.done }} / {{ d.overview.onboarding.of }}
          </p>
          <p class="type-caption text-ink-muted">
            Seit {{ fmtDay(d.overview.onboarding.startedOn) }}<span v-if="d.overview.onboarding.recruitedBy"> · geworben von {{ d.overview.onboarding.recruitedBy }}</span>
          </p>
          <ul class="flex flex-col gap-2">
            <li
              v-for="st in d.overview.onboarding.steps"
              :key="st.id"
            >
              <label class="flex items-center gap-2 type-body-s">
                <input
                  type="checkbox"
                  :checked="!!st.doneOn"
                  :disabled="!d.overview.onboarding.canEdit || busy === `step-${st.id}`"
                  class="accent-(--accent)"
                  @change="toggleStep(st.id, ($event.target as HTMLInputElement).checked)"
                >
                <span :class="st.doneOn ? 'text-ok-text' : ''">{{ st.text }}</span>
                <span
                  v-if="st.doneOn"
                  class="type-caption text-ink-dim"
                >{{ fmtDay(st.doneOn) }}{{ st.by ? ` · ${st.by}` : '' }}</span>
              </label>
            </li>
          </ul>
          <UButton
            v-if="d.overview.onboarding.canEdit"
            label="In die Mannschaft übernehmen"
            :disabled="!d.overview.onboarding.all"
            :loading="busy === 'takeover'"
            class="self-start"
            @click="takeOver"
          />
        </section>

        <!-- Urlaub -->
        <section
          v-if="d.access.see.leave"
          class="eu-card flex flex-col gap-3 p-5"
          data-testid="leave"
        >
          <p class="type-label text-ink-dim">
            URLAUB
          </p>
          <ul
            v-if="d.overview.leaves.length"
            class="flex flex-col divide-y divide-line"
          >
            <li
              v-for="l in d.overview.leaves"
              :key="l.id"
              class="flex items-center justify-between gap-3 py-2 type-body-s"
            >
              <span>{{ leaveText(l) }}<span
                v-if="l.reason"
                class="text-ink-muted"
              > · {{ l.reason }}</span></span>
              <span class="flex items-center gap-2">
                <span
                  class="type-tag"
                  :class="l.status === 'approved' ? 'text-ok-text' : l.status === 'rejected' ? 'text-danger-text' : 'text-warn-text'"
                >{{ LEAVE_STATUS[l.status] }}</span>
                <UButton
                  v-if="d.access.self && l.status === 'pending'"
                  size="xs"
                  variant="ghost"
                  color="neutral"
                  label="Zurückziehen"
                  @click="act(`leave-${l.id}`, () => $fetch(`/api/leave/${l.id}`, { method: 'DELETE' }), 'Antrag zurückgezogen.')"
                />
              </span>
            </li>
          </ul>
          <p
            v-else
            class="type-body-s text-ink-dim"
          >
            Kein Urlaub eingetragen.
          </p>
          <form
            v-if="d.access.self"
            class="grid grid-cols-2 gap-3 border-t border-line pt-3"
            @submit.prevent="requestLeave"
          >
            <label class="flex flex-col gap-1 type-body-s">
              <span class="text-ink-muted">Von *</span>
              <input
                v-model="leaveForm.fromOn"
                type="date"
                class="eu-control"
                name="fromOn"
                required
              >
            </label>
            <label class="flex flex-col gap-1 type-body-s">
              <span class="text-ink-muted">Bis (leer = bis auf Weiteres)</span>
              <input
                v-model="leaveForm.toOn"
                type="date"
                class="eu-control"
                name="toOn"
              >
            </label>
            <label class="col-span-2 flex flex-col gap-1 type-body-s">
              <span class="text-ink-muted">Anmerkung</span>
              <input
                v-model="leaveForm.reason"
                class="eu-control"
                name="reason"
                maxlength="255"
              >
            </label>
            <p
              v-if="leaveError"
              class="col-span-2 type-body-s text-danger-text"
              role="alert"
            >
              {{ leaveError }}
            </p>
            <UButton
              type="submit"
              label="Urlaub beantragen"
              :loading="busy === 'leave'"
              class="col-span-2 justify-self-start"
            />
          </form>
        </section>

        <section class="eu-card p-5 type-body-s text-ink-muted">
          Beförderungsstand, laufende Sanktionen und besondere Zeiten folgen mit den Ausbaustufen „Zeiten“ und „Beförderung“.
        </section>
      </div>
    </div>

    <!-- Einsätze -->
    <section
      v-else-if="tab === 'ops'"
      class="eu-card overflow-x-auto"
    >
      <table class="eu-table">
        <thead>
          <tr>
            <th>Datum</th>
            <th>Einsatz</th>
            <th>Art</th>
            <th>Rolle</th>
            <th>Bereich</th>
            <th>Stunden</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="o in d.ops"
            :key="o.id"
          >
            <td class="type-data">
              {{ fmtDay(o.date) }}
            </td>
            <td>{{ o.title }}</td>
            <td class="text-ink-soft">
              {{ TYPE_LABEL[o.type] ?? o.type }}
            </td>
            <td>{{ o.role ?? '–' }}</td>
            <td class="text-ink-soft">
              {{ o.area ?? '–' }}
            </td>
            <td class="type-data">
              {{ o.hours != null ? o.hours.toLocaleString('de-DE') : '–' }}
            </td>
          </tr>
          <tr v-if="!d.ops.length">
            <td
              colspan="6"
              class="py-8 text-center text-ink-dim"
            >
              Noch keine Einsätze erfasst.
            </td>
          </tr>
        </tbody>
      </table>
    </section>

    <!-- Feedback -->
    <section
      v-else-if="tab === 'fb'"
      class="eu-card p-5 type-body-s text-ink-muted"
    >
      Feedback an Personen folgt mit der Ausbaustufe „AAR, Zeiten & Feedback“.
    </section>

    <!-- Dienstakte (DO-07) -->
    <section
      v-else-if="tab === 'akte' && d.records"
      class="eu-card overflow-x-auto"
      data-testid="records"
    >
      <p
        v-if="d.access.self"
        class="border-b border-line px-5 py-3 type-body-s text-ink-muted"
      >
        Deine eigene Akte kannst du nur lesen; Korrekturen und Sanktionen gehen bei dir selbst nicht.
      </p>
      <table class="eu-table">
        <thead>
          <tr>
            <th>Datum</th>
            <th>Art</th>
            <th>Eintrag</th>
            <th>Von</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="r in d.records"
            :key="r.id"
          >
            <td class="type-data">
              {{ fmtDay(r.date) }}
            </td>
            <td class="type-tag text-ink-soft">
              {{ r.kind }}
            </td>
            <td>
              {{ r.text }}
              <p
                v-if="r.comment"
                class="type-caption text-ink-muted"
              >
                {{ r.comment }}
              </p>
            </td>
            <td class="text-ink-muted">
              {{ r.by || '–' }}
            </td>
          </tr>
        </tbody>
      </table>
    </section>

    <!-- Qualifikationen & Slots -->
    <div
      v-else-if="tab === 'qual'"
      class="flex flex-col gap-4"
    >
      <p class="type-body-s text-ink-muted">
        Stundennachweis und Ausbildungszeit je Bereich folgen mit der Ausbaustufe „Zeiten“. Slotfreigaben: X frei · 1 ab 1st UP · 2 ab 2nd UP · N verboten · – nur durch den Zeus.
      </p>
      <section
        v-for="a in d.areas"
        :key="a.id"
        class="eu-card p-5"
      >
        <p class="type-label flex items-center gap-2 text-ink-dim">
          <span
            class="inline-block size-2 rounded-full"
            :style="{ background: a.color }"
          />{{ a.name }}
        </p>
        <ul class="mt-3 grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-2">
          <li
            v-for="r in a.roles"
            :key="r.id"
            class="flex items-center justify-between gap-2 rounded-md border border-line px-3 py-2 type-body-s"
          >
            <span :title="r.hint">{{ r.name }}</span>
            <span
              class="type-data"
              :class="r.level === 'X' ? 'text-ok-text' : r.level === 'N' ? 'text-danger-text' : r.level ? 'text-warn-text' : 'text-ink-dim'"
            >{{ r.level ?? (r.baseUnlock ? 'Grund' : '–') }}</span>
          </li>
        </ul>
      </section>
    </div>

    <!-- Interne Notizen (DO-09) -->
    <section
      v-else-if="tab === 'notes' && d.notes"
      class="eu-card flex flex-col gap-3 p-5"
      data-testid="notes"
    >
      <form
        class="flex flex-col gap-2"
        @submit.prevent="addNote"
      >
        <textarea
          v-model="noteText"
          class="eu-control min-h-20"
          placeholder="Neue Notiz …"
          aria-label="Neue Notiz"
          maxlength="5000"
        />
        <UButton
          type="submit"
          label="Notiz speichern"
          :disabled="!noteText.trim()"
          :loading="busy === 'note'"
          class="self-start"
        />
      </form>
      <ul class="flex flex-col divide-y divide-line">
        <li
          v-for="n in d.notes"
          :key="n.id"
          class="flex items-start justify-between gap-3 py-3"
        >
          <div>
            <p class="type-body-s whitespace-pre-line">
              {{ n.text }}
            </p>
            <p class="type-caption text-ink-dim">
              {{ fmtWhen(n.at) }}{{ n.by ? ` · ${n.by}` : '' }}
            </p>
          </div>
          <UButton
            size="xs"
            variant="ghost"
            color="error"
            label="Löschen"
            :loading="busy === `note-${n.id}`"
            @click="deleteNote(n.id)"
          />
        </li>
      </ul>
      <p
        v-if="!d.notes.length"
        class="type-body-s text-ink-dim"
      >
        Keine Notizen.
      </p>
    </section>

    <!-- Verwaltung (DO-10) -->
    <div
      v-else-if="tab === 'adm' && d.access.admin"
      class="flex flex-col gap-6"
      data-testid="admin"
    >
      <section
        v-if="d.access.can.career && d.admin"
        class="eu-card flex flex-col gap-4 p-5"
        data-testid="admin-assignment"
      >
        <p class="type-label text-ink-dim">
          LAUFBAHN, DIENSTPOSTEN &amp; OE
        </p>
        <div class="flex flex-wrap gap-3">
          <label class="flex flex-col gap-1 type-body-s">
            <span class="text-ink-muted">Laufbahn</span>
            <select
              v-model="assign.careerId"
              class="eu-control"
              name="careerId"
              @change="confirmIssues = null"
            >
              <option
                v-for="c in d.admin.careers"
                :key="c.id"
                :value="String(c.id)"
              >
                {{ c.name }}
              </option>
            </select>
          </label>
          <label class="flex flex-col gap-1 type-body-s">
            <span class="text-ink-muted">OE</span>
            <select
              v-model="assign.orgUnitId"
              class="eu-control"
              name="orgUnitId"
            >
              <option value="">
                Ohne Zuordnung
              </option>
              <option
                v-for="u in d.admin.orgUnits.filter(x => x.kind !== 'unassigned')"
                :key="u.id"
                :value="String(u.id)"
              >
                {{ u.name }}
              </option>
            </select>
          </label>
          <label class="flex flex-col gap-1 type-body-s">
            <span class="text-ink-muted">Datum (leer = heute)</span>
            <input
              v-model="assign.date"
              type="date"
              class="eu-control"
              name="date"
            >
          </label>
          <label class="flex min-w-[240px] flex-1 flex-col gap-1 type-body-s">
            <span class="text-ink-muted">Notiz für die Akte</span>
            <input
              v-model="assign.note"
              class="eu-control"
              name="note"
              maxlength="2000"
            >
          </label>
        </div>
        <fieldset>
          <legend class="type-body-s text-ink-muted">
            Dienstposten
          </legend>
          <div class="mt-2 grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-2">
            <label
              v-for="p in d.admin.posts"
              :key="p.id"
              class="flex items-start gap-2 rounded-md border border-line px-3 py-2 type-body-s"
            >
              <input
                type="checkbox"
                :checked="assign.postIds.includes(p.id)"
                class="mt-1 accent-(--accent)"
                :name="`post-${p.name}`"
                @change="togglePost(p.id)"
              >
              <span class="flex flex-col">
                <span>{{ p.name }}</span>
                <span
                  v-if="p.minRank || p.careers.length"
                  class="type-caption"
                  :class="postIssues(p).length ? 'text-warn-text' : 'text-ok-text'"
                >
                  {{ postIssues(p).length ? `fehlt: ${postIssues(p).join(', ')}` : 'Voraussetzungen erfüllt' }}
                </span>
              </span>
            </label>
          </div>
        </fieldset>
        <div
          v-if="confirmIssues"
          class="rounded-md border border-warn bg-warn-soft px-4 py-3 type-body-s text-warn-text"
          role="alert"
        >
          <p class="font-semibold">
            Voraussetzungen nicht erfüllt:
          </p>
          <ul class="list-disc pl-5">
            <li
              v-for="i in confirmIssues"
              :key="i"
            >
              {{ i }}
            </li>
          </ul>
        </div>
        <div class="flex gap-2">
          <UButton
            v-if="!confirmIssues"
            label="Speichern"
            :loading="busy === 'assign'"
            @click="saveAssignment(false)"
          />
          <UButton
            v-else
            color="warning"
            label="Trotzdem vergeben"
            :loading="busy === 'assign'"
            @click="saveAssignment(true)"
          />
        </div>
      </section>

      <section
        v-if="d.access.can.unlock"
        class="eu-card flex flex-col gap-4 p-5"
        data-testid="admin-unlocks"
      >
        <p class="type-label text-ink-dim">
          SLOTFREIGABEN
        </p>
        <div
          v-for="a in d.areas"
          :key="a.id"
        >
          <p class="type-body-s text-ink-muted">
            {{ a.name }}
          </p>
          <ul class="mt-2 grid grid-cols-[repeat(auto-fill,minmax(300px,1fr))] gap-2">
            <li
              v-for="r in a.roles"
              :key="r.id"
              class="flex items-center justify-between gap-2 rounded-md border border-line px-3 py-1.5 type-body-s"
            >
              <span>{{ r.name }}</span>
              <span
                class="flex overflow-hidden rounded-sm border border-line-control"
                role="group"
                :aria-label="`Freigabe ${r.name}`"
              >
                <button
                  v-for="lv in LEVELS"
                  :key="lv.label"
                  type="button"
                  class="w-7 py-0.5 type-data"
                  :class="levelClass(lv.value, r.level === lv.value)"
                  :title="lv.title"
                  :aria-pressed="r.level === lv.value"
                  :disabled="busy === `unlock-${r.id}`"
                  @click="r.level !== lv.value && setUnlock(r.id, lv.value)"
                >
                  {{ lv.label }}
                </button>
              </span>
            </li>
          </ul>
        </div>
      </section>

      <section
        v-if="d.access.can.discord && d.discord"
        class="eu-card flex flex-col gap-3 p-5"
        data-testid="admin-discord"
      >
        <p class="type-label text-ink-dim">
          DISCORD-KONTO
        </p>
        <p
          v-if="d.discord.linked"
          class="type-body-s"
        >
          <span class="type-data">{{ d.discord.externalId }}</span>
          <span v-if="d.discord.displayName"> · {{ d.discord.displayName }}</span>
          <span
            class="ml-2 type-tag"
            :class="d.discord.confirmed ? 'text-ok-text' : 'text-warn-text'"
          >{{ d.discord.confirmed ? 'bestätigt' : 'Bestätigung bei der nächsten Anmeldung' }}</span>
        </p>
        <p
          v-else
          class="type-body-s text-ink-dim"
        >
          Kein Discord-Konto verbunden.
        </p>
        <form
          class="flex flex-wrap items-end gap-2"
          @submit.prevent="linkDiscord"
        >
          <label class="flex flex-col gap-1 type-body-s">
            <span class="text-ink-muted">Discord-ID (17–20 Ziffern)</span>
            <input
              v-model="discordId"
              class="eu-control type-data"
              inputmode="numeric"
              name="discordId"
            >
          </label>
          <UButton
            type="submit"
            :label="d.discord.linked ? 'Ersetzen' : 'Verbinden'"
            :disabled="!discordId.trim()"
            :loading="busy === 'discord'"
          />
          <UButton
            v-if="d.discord.linked"
            variant="outline"
            color="error"
            label="Trennen"
            :disabled="busy === 'discord'"
            @click="unlinkDiscord"
          />
        </form>
      </section>

      <p
        v-if="laterBlocks.length"
        class="type-body-s text-ink-muted"
      >
        {{ laterBlocks.join(', ') }}: folgen mit den Ausbaustufen „Zeiten“ und „Beförderung & Sanktionen“.
      </p>
    </div>
  </div>
</template>
