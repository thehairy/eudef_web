<script setup lang="ts">
/*
 * Dossier einer Person (04 Profil / Dossier, DO-01 ff.), aufgebaut wie die Demo (Panel.dc.html, „04 PROFIL / DOSSIER“).
 * Der Server liefert nur, was der Betrachter sehen darf; die Reiter folgen denselben Regeln (dossierAccess in @eudef/domain).
 * Karten späterer Ausbaustufen (Beförderungsstand, Sanktionen, Stunden, Feedback) zeigen bis dahin nur ihren Rahmen.
 */
import { postRequirementIssues } from '@eudef/domain'
import { apiError, chip, fmtDay, S, STATUS_STYLE } from '~/utils/format'

const props = defineProps<{ memberId: number }>()
const toast = useToast()
const router = useRouter()
function goBack() {
  if (import.meta.client && window.history.state?.back) router.back()
  else navigateTo('/portal/mitglieder')
}
const { data, refresh, error } = await useFetch(() => `/api/members/${props.memberId}`)

type Tab = 'ov' | 'ops' | 'fb' | 'akte' | 'qual' | 'notes' | 'adm'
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

/* ---------- Kopf ---------- */
const stripe = computed(() => (d.value?.header.orgUnit && d.value.header.orgUnit.kind !== 'unassigned' ? d.value.header.orgUnit.color : 'var(--accent)'))
const oeStyle = computed(() => (d.value?.header.orgUnit && d.value.header.orgUnit.kind !== 'unassigned' ? chip(d.value.header.orgUnit.color) : S.dim))
const fmtH = (h: number) => `${Math.round(h)} h`
const fmt1 = (h: number) => h.toLocaleString('de-DE', { maximumFractionDigits: 1 })
const kpis = computed(() => {
  const t = d.value?.totals
  if (!t) return []
  return [
    { label: 'EINSÄTZE', value: String(t.operations) },
    { label: 'EINSATZSTUNDEN', value: fmtH(t.hours) },
    { label: 'AUSBILDUNGEN', value: String(t.trainings) },
    { label: 'IN 12 MONATEN', value: `${t.lastYear} Eins.` },
  ]
})

/* ---------- Reiter ---------- */
const tabs = computed(() => {
  const x = d.value
  if (!x) return []
  const label: Record<Tab, string> = {
    ov: 'Übersicht',
    ops: `Einsätze (${x.ops.length})`,
    fb: 'Feedback (0)',
    akte: 'Dienstakte',
    qual: 'Qualifikationen & Slots',
    notes: `Interne Notizen (${x.notes?.length ?? 0})`,
    adm: 'Verwaltung',
  }
  return (x.access.tabs as Tab[]).map(t => ({ key: t, label: label[t] }))
})

/* ---------- Übersicht ---------- */
const MONTHS = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez']
const months = computed(() => {
  const list = d.value?.overview.activity ?? []
  const max = Math.max(1, ...list.map(a => a.count))
  return list.map((a) => {
    const [y, m] = a.month.split('-').map(Number) as [number, number]
    return { key: a.month, label: MONTHS[m - 1]!, count: a.count, title: `${MONTHS[m - 1]} ${y}: ${a.count} Einsätze`, h: a.count ? Math.max(4, Math.round(a.count / max * 84)) : 2 }
  })
})

const leaveRange = (l: { fromOn: string | null, toOn: string | null }) =>
  l.toOn ? `${fmtDay(l.fromOn)} – ${fmtDay(l.toOn)}` : l.fromOn ? `ab ${fmtDay(l.fromOn)}` : 'laufend'
function leaveStatus(l: { status: string, toOn: string | null }) {
  if (l.status === 'approved' && !l.toOn) return { label: 'AKTIV', style: S.warn }
  if (l.status === 'approved') return { label: 'BESTÄTIGT', style: S.ok }
  if (l.status === 'rejected') return { label: 'ABGELEHNT', style: S.no }
  return { label: 'OFFEN', style: S.warn }
}

/* Urlaub beantragen (eigenes Profil, MG-06) */
const leaveForm = reactive({ fromOn: '', toOn: '', reason: '' })
const leaveError = ref('')
const leaveOk = ref('')
async function requestLeave() {
  leaveError.value = ''
  leaveOk.value = ''
  busy.value = 'leave'
  try {
    await $fetch('/api/leave', { method: 'POST', body: { fromOn: leaveForm.fromOn || null, toOn: leaveForm.toOn || null, reason: leaveForm.reason } })
    Object.assign(leaveForm, { fromOn: '', toOn: '', reason: '' })
    leaveOk.value = 'Urlaub beantragt. Die Bestätigung erfolgt in der Mitgliederliste.'
    await refresh()
  }
  catch (e) {
    leaveError.value = apiError(e).message
  }
  finally {
    busy.value = null
  }
}

/* Slotfreigaben: Gruppen wie in der Demo (ulGroups) */
const UL_GROUPS = [
  { level: 'X', title: 'FREIGESCHALTET', style: S.ok },
  { level: '1', title: 'FEST AB 1st UP', style: S.warn },
  { level: '2', title: 'FEST AB 2nd UP', style: S.warn },
  { level: 'N', title: 'VERBOTEN', style: S.no },
] as const
const allRoles = computed(() => (d.value?.areas ?? []).flatMap(a => a.roles))
const ulGroups = computed(() => UL_GROUPS.map((g) => {
  const roles = allRoles.value.filter(r => r.level === g.level)
  return { ...g, roles, count: roles.length }
}).filter(g => g.count))
const ulNone = computed(() => allRoles.value.filter(r => !r.level).length)

/* ---------- Aufnahme (MG-08, MG-09) ---------- */
const toggleStep = (stepId: number, done: boolean) => act(`step-${stepId}`, () => $fetch(`/api/members/${props.memberId}/onboarding`, { method: 'POST', body: { stepId, done } }))
const takeOver = () => act('takeover', () => $fetch(`/api/members/${props.memberId}/takeover`, { method: 'POST' }), 'In die Mannschaft übernommen.')
const STEP_DONE = 'border-color: rgba(127,209,174,0.55); background: rgba(127,209,174,0.10); color: var(--ok-text)'
const STEP_OPEN = 'border-color: var(--line-control); background: transparent; color: var(--ink-dim)'

/* ---------- Dienstakte (DO-07) ---------- */
const KIND_STYLE: Record<string, string> = {
  EINTRITT: S.mute,
  LAUFBAHN: 'background: transparent; color: var(--accent-text); border: 1px dashed var(--accent)',
  SANKTION: S.no,
  FEHLEN: S.no,
  ENTLASSUNG: S.dim,
  SONSTIGES: S.dim,
  BEFÖRDERUNG: S.ok,
  DEGRADIERUNG: S.no,
  DIENSTPOSTEN: 'background: transparent; color: var(--accent-text); border: 1px solid var(--accent)',
  QUALIFIKATION: 'background: transparent; color: var(--ink-soft); border: 1px solid var(--line-control)',
  KORREKTUR: 'background: var(--line); color: var(--ink-soft); border: 1px solid transparent',
  DISCORD: S.mute,
  WIEDERAUFNAHME: S.ok,
}
const KIND_DOT: Record<string, string> = {
  EINTRITT: '#9AA3B2', LAUFBAHN: 'var(--accent-text)', SANKTION: '#F2A0A0', FEHLEN: '#F2A0A0', ENTLASSUNG: '#5F6879', SONSTIGES: '#3A4150',
  BEFÖRDERUNG: 'var(--accent)', DEGRADIERUNG: '#F2A0A0', DIENSTPOSTEN: 'var(--accent-text)', QUALIFIKATION: '#C9CED6', KORREKTUR: '#5F6879', DISCORD: '#9AA3B2', WIEDERAUFNAHME: 'var(--accent)',
}
const legend = computed(() => Object.keys(KIND_STYLE).filter(k => d.value?.records?.some(r => r.kind === k)))

/* ---------- Notizen (DO-09) ---------- */
const noteText = ref('')
async function addNote() {
  if (!noteText.value.trim()) return
  if (await act('note', () => $fetch(`/api/members/${props.memberId}/notes`, { method: 'POST', body: { text: noteText.value } }), 'Notiz gespeichert.')) noteText.value = ''
}
const deleteNote = (id: number) => act(`note-${id}`, () => $fetch(`/api/members/${props.memberId}/notes/${id}`, { method: 'DELETE' }))

/* ---------- Verwaltung: Laufbahn, Dienstposten, OE (DO-16, DO-23) ---------- */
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
function postStyle(on: boolean) {
  return on
    ? 'background: var(--accent-soft); color: var(--accent-text); border: 1px solid var(--accent)'
    : 'background: var(--surface-200); color: var(--ink-soft); border: 1px solid var(--line-control)'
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

/* ---------- Verwaltung: Slotfreigaben (DO-17), wie in der Demo erst sammeln, dann speichern ---------- */
const SEG = [
  { value: null, label: '–', title: 'Keine Freigabe', color: '#9AA3B2', bg: 'rgba(154,163,178,0.16)' },
  { value: '2', label: '2nd', title: 'Fest ab 2nd UP', color: '#F0C36A', bg: 'rgba(224,164,58,0.16)' },
  { value: '1', label: '1st', title: 'Fest ab 1st UP', color: '#F0C36A', bg: 'rgba(224,164,58,0.26)' },
  { value: 'X', label: 'Frei', title: 'Freigeschaltet', color: '#7FD1AE', bg: 'rgba(127,209,174,0.18)' },
  { value: 'N', label: '✕', title: 'Verboten', color: '#F2A0A0', bg: 'rgba(242,160,160,0.16)' },
] as const
type Level = typeof SEG[number]['value']
const ulDraft = reactive<Record<number, Level>>({})
const ulNote = ref('')
watch(allRoles, (roles) => {
  for (const k of Object.keys(ulDraft)) delete ulDraft[Number(k)]
  for (const r of roles) ulDraft[r.id] = r.level as Level
}, { immediate: true })
const ulChanged = computed(() => allRoles.value.filter(r => (ulDraft[r.id] ?? null) !== (r.level ?? null)))
function segStyle(i: number, seg: typeof SEG[number], on: boolean) {
  const radius = i === 0 ? 'border-radius: 4px 0 0 4px; ' : i === SEG.length - 1 ? 'border-radius: 0 4px 4px 0; ' : 'border-radius: 0; '
  return radius + (on
    ? `z-index: 1; background: ${seg.bg}; color: ${seg.color}; border-color: ${seg.color}; font-weight: 700`
    : 'z-index: 0; background: var(--surface-100); color: var(--ink-dim); border-color: var(--line-strong)')
}
async function saveUnlocks() {
  const changes = ulChanged.value.map(r => ({ roleId: r.id, level: ulDraft[r.id] ?? null }))
  if (!changes.length) {
    toast.add({ title: 'Keine Freigabe geändert.' })
    return
  }
  if (await act('unlock', () => $fetch(`/api/members/${props.memberId}/unlock`, { method: 'POST', body: { changes, note: ulNote.value } }), `${changes.length} Freigabe(n) gespeichert. Wirkt sofort in allen Slotlisten.`)) ulNote.value = ''
}

/* ---------- Verwaltung: Discord (DO-22) ---------- */
const discordId = ref('')
const askUnlink = ref(false)
async function linkDiscord() {
  if (await act('discord', () => $fetch(`/api/members/${props.memberId}/discord`, { method: 'POST', body: { discordId: discordId.value } }), 'Discord-ID eingetragen.')) discordId.value = ''
}
async function unlinkDiscord() {
  if (await act('discord', () => $fetch(`/api/members/${props.memberId}/discord`, { method: 'DELETE' }), 'Discord-Verbindung getrennt.')) askUnlink.value = false
}

const btnPrimary = 'min-height: 40px; padding: 0 16px; border-radius: 4px; border: none; background: var(--accent); color: var(--bg); font-size: 13px; font-weight: 600; cursor: pointer'
const ctl = 'min-height: 40px; padding: 0 10px; background: var(--bg)'
</script>

<template>
  <PortalPage
    title="Dossier"
    :crumb="`MITGLIEDER / ${d?.header.callsign ?? ''}`"
  >
    <div
      v-if="error"
      class="eu-card c-muted"
      style="padding: 24px"
    >
      Dieses Dossier gibt es nicht.
    </div>
    <div
      v-else-if="d"
      class="pt-col g-20"
      data-testid="dossier"
    >
      <button
        v-if="!d.access.self"
        type="button"
        class="c-soft t-14"
        style="align-self: flex-start; min-height: 40px; padding: 0 4px; background: transparent; border: none; cursor: pointer"
        @click="goBack"
      >
        ← Zurück
      </button>

      <!-- Kopf (DO-02) -->
      <section
        class="eu-card"
        style="overflow: hidden"
      >
        <div :style="`height: 6px; background: ${stripe}`" />
        <div
          class="pt-wrap pt-center"
          style="padding: 24px; gap: 24px 40px"
        >
          <div
            class="pt-flex pt-center g-20"
            style="flex: 2 1 420px; min-width: 0"
          >
            <div
              class="pt-flex pt-center g-6"
              style="width: 96px; height: 112px; flex: none; border: 1px solid var(--line-strong); border-radius: 4px; background: var(--bg); flex-direction: column; justify-content: center"
            >
              <img
                v-if="d.header.rank?.insignia"
                :src="d.header.rank.insignia"
                :alt="`Rangabzeichen ${d.header.rank.name}`"
                :title="`Rangabzeichen ${d.header.rank.name}`"
                width="80"
                height="33"
                style="width: 80px; height: 33px; object-fit: contain; flex: none; vertical-align: middle; border-radius: 2px"
              >
              <svg
                v-else
                width="44"
                height="30"
                viewBox="0 0 44 30"
                fill="none"
              ><path
                d="M4 12 L22 3 L40 12"
                stroke="var(--accent-text)"
                stroke-width="3"
              /><path
                d="M4 20 L22 11 L40 20"
                stroke="var(--accent-text)"
                stroke-width="3"
              /><path
                d="M4 28 L22 19 L40 28"
                stroke="#3A4150"
                stroke-width="3"
              /></svg>
              <span style="font-family: var(--font-display); font-weight: 700; font-size: 18px">{{ d.header.rank?.abbr ?? '—' }}</span>
            </div>
            <div style="min-width: 0">
              <p class="pt-label c-dim m-0">
                DOSSIER · #{{ String(d.header.id).padStart(3, '0') }}
              </p>
              <h2
                style="margin: 4px 0 0; font-family: var(--font-display); font-weight: 700; font-size: 48px; line-height: 1; overflow-wrap: anywhere"
                data-testid="dossier-callsign"
              >
                {{ d.header.callsign }}
              </h2>
              <p
                class="c-soft"
                style="margin: 8px 0 0"
              >
                {{ d.header.rank?.name ?? '—' }}
              </p>
              <div
                class="pt-wrap g-6"
                style="margin-top: 8px"
              >
                <span :style="`font-family: var(--font-mono); font-size: 11px; padding: 3px 8px; border-radius: 2px; ${oeStyle}`">{{ d.header.orgUnit?.name ?? 'Ohne Zuordnung' }}</span>
                <span
                  v-for="(sf, i) in d.header.staff"
                  :key="i"
                  :style="`font-family: var(--font-mono); font-size: 11px; padding: 3px 8px; border-radius: 2px; ${chip(sf.color)}`"
                >{{ sf.label }}</span>
                <span
                  v-if="d.header.isSuperuser"
                  class="eu-mono c-gold t-11"
                  style="padding: 3px 8px; border-radius: 2px; border: 1px solid var(--gold-line)"
                >Superuser</span>
              </div>
              <p
                v-if="d.discord"
                class="eu-mono t-12 pt-flex pt-center g-8"
                style="margin: 6px 0 0"
              >
                <span
                  aria-hidden="true"
                  class="pt-center"
                  style="width: 20px; height: 20px; flex: none; border-radius: 3px; background: var(--discord); display: inline-flex; justify-content: center"
                ><img
                  src="/img/discord/discord-symbol-white.svg"
                  alt=""
                  width="13"
                  height="10"
                  style="display: block; width: 13px; height: 10px"
                ></span>
                <span
                  v-if="d.discord.linked"
                  class="c-soft"
                >{{ d.discord.displayName || `ID ${d.discord.externalId}` }}</span>
                <span
                  v-else
                  class="c-warn"
                >Kein Discord-Konto verbunden</span>
              </p>
              <span
                data-testid="dossier-status"
                :style="`display: inline-block; margin-top: 10px; font-family: var(--font-mono); font-size: 11px; padding: 3px 8px; border-radius: 2px; ${STATUS_STYLE[d.header.status] ?? S.dim}`"
              >{{ d.header.status.toUpperCase() }}</span>
              <div
                v-if="d.header.dischargedOn"
                role="status"
                class="pt-wrap pt-center"
                style="margin-top: 10px; gap: 8px 12px; padding: 8px 12px; border: 1px solid var(--danger); border-radius: 4px; background: rgba(185,28,28,0.12)"
              >
                <span class="c-danger t-13">Entlassen am {{ fmtDay(d.header.dischargedOn) }}<template v-if="d.header.dischargeReason">: {{ d.header.dischargeReason }}</template>.</span>
              </div>
            </div>
          </div>
          <dl
            class="t-14 m-0"
            style="flex: 1 1 280px; display: grid; grid-template-columns: auto 1fr; gap: 8px 16px"
          >
            <dt class="c-dim">
              Laufbahn
            </dt><dd class="m-0">
              {{ d.header.career ?? '—' }}
            </dd>
            <dt class="c-dim">
              Dienstposten
            </dt><dd
              class="m-0"
              data-testid="dossier-posts"
            >
              {{ d.header.posts.length ? d.header.posts.join(', ') : '—' }}
            </dd>
            <dt class="c-dim">
              Eintritt
            </dt><dd class="eu-mono t-13 m-0">
              {{ d.header.joinedOn ? fmtDay(d.header.joinedOn) : '—' }}
            </dd>
            <dt class="c-dim">
              Erster erfasster Einsatz
            </dt><dd class="eu-mono t-13 m-0">
              {{ d.header.firstOperationOn ? fmtDay(d.header.firstOperationOn) : '—' }}
            </dd>
            <dt class="c-dim">
              Letzte Beförderung
            </dt><dd class="eu-mono t-13 m-0">
              {{ d.header.lastPromotionOn ? fmtDay(d.header.lastPromotionOn) : '—' }}
            </dd>
            <dt class="c-dim">
              Zuletzt aktiv
            </dt><dd class="eu-mono t-13 m-0">
              {{ d.header.lastActiveOn ? fmtDay(d.header.lastActiveOn) : '—' }}
            </dd>
            <dt class="c-dim">
              Nächster Rang
            </dt><dd class="m-0">
              {{ d.header.nextRank?.name ?? '—' }}
            </dd>
          </dl>
        </div>
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); border-top: 1px solid var(--line)">
          <div
            v-for="k in kpis"
            :key="k.label"
            style="padding: 16px 24px; border-right: 1px solid var(--line)"
          >
            <div
              class="eu-mono c-dim t-11"
              style="letter-spacing: 0.1em"
            >
              {{ k.label }}
            </div>
            <div style="font-family: var(--font-display); font-weight: 700; font-size: 32px; line-height: 1.1">
              {{ k.value }}
            </div>
          </div>
        </div>
      </section>

      <!-- Aufnahme (MG-08, MG-09) -->
      <section
        v-if="d.overview.onboarding && (d.overview.onboarding.canEdit || d.access.self)"
        aria-label="Aufnahme"
        class="pt-col g-10"
        style="background: var(--surface-200); border: 1px solid var(--gold-line); border-radius: 4px; padding: 14px 20px"
        data-testid="onboarding"
      >
        <div
          class="pt-wrap g-8"
          style="justify-content: space-between"
        >
          <span class="pt-label c-gold">AUFNAHME · ANWÄRTER</span><span class="eu-mono c-muted t-11">{{ d.overview.onboarding.done }} / {{ d.overview.onboarding.of }} erledigt</span>
        </div>
        <span class="c-muted t-12">{{ [d.overview.onboarding.startedOn ? `Angelegt ${fmtDay(d.overview.onboarding.startedOn)}` : '', d.overview.onboarding.recruitedBy ? `Geworben von ${d.overview.onboarding.recruitedBy}` : ''].filter(Boolean).join(' · ') }}</span>
        <ul class="pt-list pt-col g-6">
          <li
            v-for="st in d.overview.onboarding.steps"
            :key="st.id"
            class="t-14 pt-flex pt-center g-10"
          >
            <button
              v-if="d.overview.onboarding.canEdit"
              type="button"
              :aria-pressed="!!st.doneOn"
              :aria-label="`${st.text} abhaken`"
              :disabled="busy === `step-${st.id}`"
              :style="`width: 26px; height: 26px; flex: none; border-radius: 4px; border: 1px solid; font-size: 14px; font-weight: 700; cursor: pointer; ${st.doneOn ? STEP_DONE : STEP_OPEN}`"
              @click="toggleStep(st.id, !st.doneOn)"
            >
              {{ st.doneOn ? '✓' : '' }}
            </button>
            <span
              v-else
              aria-hidden="true"
              :style="`width: 26px; height: 26px; flex: none; border-radius: 4px; border: 1px solid; display: inline-flex; align-items: center; justify-content: center; font-size: 14px; font-weight: 700; ${st.doneOn ? STEP_DONE : STEP_OPEN}`"
            >{{ st.doneOn ? '✓' : '' }}</span>
            <span style="flex: 1 1 auto">{{ st.text }}</span>
            <span class="eu-mono c-dim t-11">{{ st.doneOn ? `${fmtDay(st.doneOn)}${st.by ? ` · ${st.by}` : ''}` : 'offen' }}</span>
          </li>
        </ul>
        <button
          v-if="d.overview.onboarding.canEdit && d.overview.onboarding.all"
          type="button"
          :disabled="busy === 'takeover'"
          :style="`align-self: flex-start; ${btnPrimary}`"
          @click="takeOver"
        >
          In die Mannschaft übernehmen (Rang Schütze)
        </button>
        <span
          v-else-if="d.overview.onboarding.canEdit"
          class="c-dim t-12"
        >Übernahme in die Mannschaft, sobald alle Punkte erledigt sind.</span>
      </section>

      <!-- Reiter -->
      <div
        role="tablist"
        aria-label="Dossier-Bereiche"
        class="pt-divider pt-wrap"
      >
        <button
          v-for="t in tabs"
          :key="t.key"
          type="button"
          role="tab"
          :aria-selected="tab === t.key"
          :data-testid="`tab-${t.key}`"
          :style="`min-height: 48px; padding: 0 18px; background: transparent; border: none; border-bottom: 2px solid transparent; margin-bottom: -1px; font-size: 14px; font-weight: 600; cursor: pointer; ${tab === t.key ? 'color: var(--ink); border-bottom-color: var(--accent)' : 'color: var(--ink-muted)'}`"
          @click="tab = t.key"
        >
          {{ t.label }}
        </button>
      </div>

      <!-- Übersicht (DO-04) -->
      <div
        v-if="tab === 'ov'"
        class="pt-wrap g-20"
        style="align-items: flex-start"
      >
        <div
          class="pt-flex g-20"
          style="flex: 2 1 460px; min-width: 0; flex-direction: column"
        >
          <section class="eu-card">
            <div
              class="pt-card-head pt-wrap g-12"
              style="justify-content: space-between"
            >
              <span class="pt-label c-dim">AKTIVITÄT · EINSÄTZE PRO MONAT</span>
              <span class="eu-mono c-muted t-11">{{ d.totals.lastYear }} in 12 Monaten</span>
            </div>
            <div
              class="g-8"
              style="padding: 20px; display: grid; grid-template-columns: repeat(12, minmax(0, 1fr)); align-items: end; height: 150px; box-sizing: border-box"
            >
              <div
                v-for="mo in months"
                :key="mo.key"
                class="pt-col pt-center g-6"
                style="height: 100%; justify-content: flex-end"
                :title="mo.title"
              >
                <span class="eu-mono c-muted t-10">{{ mo.count }}</span>
                <div :style="`width: 100%; max-width: 28px; border-radius: 2px 2px 0 0; background: var(--accent); height: ${mo.h}px`" />
                <span class="eu-mono c-dim t-10">{{ mo.label }}</span>
              </div>
            </div>
          </section>
          <section class="eu-card">
            <div class="pt-card-head">
              <span class="pt-label c-dim">LETZTE EINSÄTZE</span>
            </div>
            <ul class="pt-list">
              <li
                v-for="o in d.overview.recentOps"
                :key="o.id"
                class="pt-divider t-14 pt-center g-12"
                style="display: grid; grid-template-columns: 96px minmax(0, 1fr) auto; padding: 10px 20px"
              >
                <span class="eu-mono c-muted t-12">{{ fmtDay(o.date) }}</span>
                <span style="min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap">{{ o.title }}</span>
                <span
                  class="c-muted"
                  style="white-space: nowrap"
                >{{ o.role ?? '' }}</span>
              </li>
            </ul>
            <p
              v-if="!d.overview.recentOps.length"
              class="c-dim m-0"
              style="padding: 16px 20px"
            >
              Noch keine Einsätze erfasst.
            </p>
          </section>
        </div>

        <div
          class="pt-flex g-20"
          style="flex: 1 1 300px; min-width: 0; flex-direction: column"
        >
          <section class="eu-card">
            <div
              class="pt-card-head pt-flex g-8"
              style="justify-content: space-between"
            >
              <span class="pt-label c-dim">BEFÖRDERUNG</span>
            </div>
            <div
              class="pt-col"
              style="padding: 16px 20px; gap: 14px"
            >
              <p class="t-14 m-0">
                Nächster Rang: {{ d.header.nextRank?.name ?? '—' }}
              </p>
              <p class="c-muted t-12 m-0">
                Spielzeit und Anforderungen bis zur nächsten Beförderung folgen mit der Ausbaustufe „Beförderung“.
              </p>
            </div>
          </section>

          <section
            v-if="d.access.see.leave"
            aria-label="Urlaub"
            class="eu-card"
            data-testid="leave"
          >
            <div class="pt-card-head">
              <span class="pt-label c-dim">URLAUB</span>
            </div>
            <div
              class="pt-col g-12"
              style="padding: 14px 20px 18px"
            >
              <div
                v-for="l in d.overview.leaves"
                :key="l.id"
                class="t-14 pt-flex pt-center g-10"
                style="justify-content: space-between"
              >
                <span><span class="eu-mono t-13">{{ leaveRange(l) }}</span><br><span class="c-muted t-12">{{ l.reason }}</span></span>
                <span class="pt-flex pt-center g-8">
                  <button
                    v-if="d.access.self && l.status === 'pending'"
                    type="button"
                    class="pt-btn-quiet c-soft t-12"
                    style="min-height: 28px; padding: 0 8px; border-radius: 3px"
                    :disabled="busy === `leave-${l.id}`"
                    @click="act(`leave-${l.id}`, () => $fetch(`/api/leave/${l.id}`, { method: 'DELETE' }), 'Antrag zurückgezogen.')"
                  >Zurückziehen</button>
                  <span :style="`font-family: var(--font-mono); font-size: 10px; padding: 2px 7px; border-radius: 2px; ${leaveStatus(l).style}`">{{ leaveStatus(l).label }}</span>
                </span>
              </div>
              <p
                v-if="!d.overview.leaves.length"
                class="c-dim t-13 m-0"
              >
                Kein Urlaub eingetragen.
              </p>
              <form
                v-if="d.access.self"
                class="pt-col g-12"
                @submit.prevent="requestLeave"
              >
                <div
                  class="g-10"
                  style="display: grid; grid-template-columns: 1fr 1fr; padding-top: 10px; border-top: 1px solid var(--line)"
                >
                  <label class="eu-field">Von<input
                    v-model="leaveForm.fromOn"
                    type="date"
                    name="fromOn"
                    class="pt-control t-14"
                    :style="ctl"
                  ></label>
                  <label class="eu-field">Bis<input
                    v-model="leaveForm.toOn"
                    type="date"
                    name="toOn"
                    class="pt-control t-14"
                    :style="ctl"
                  ></label>
                  <label
                    class="eu-field"
                    style="grid-column: 1 / -1"
                  >Anmerkung (optional)<input
                    v-model="leaveForm.reason"
                    type="text"
                    name="reason"
                    maxlength="255"
                    placeholder="z. B. Prüfungsphase"
                    class="pt-control t-14"
                    :style="ctl"
                  ></label>
                </div>
                <p
                  v-if="leaveError"
                  role="alert"
                  class="c-warn t-13 m-0"
                >
                  {{ leaveError }}
                </p>
                <p
                  v-if="leaveOk"
                  role="status"
                  class="c-ok t-13 m-0"
                >
                  {{ leaveOk }}
                </p>
                <div>
                  <button
                    type="submit"
                    :disabled="busy === 'leave'"
                    style="min-height: 40px; padding: 0 16px; border-radius: 4px; border: none; background: var(--accent); color: var(--bg); font-weight: 600; font-size: 14px; cursor: pointer"
                  >
                    Urlaub beantragen
                  </button>
                </div>
              </form>
            </div>
          </section>

          <section class="eu-card">
            <div
              class="pt-card-head pt-flex g-8"
              style="justify-content: space-between"
            >
              <span class="pt-label c-dim">SLOTFREIGABEN</span><button
                type="button"
                style="padding: 0; border: none; background: none; color: var(--accent-text); font-size: 12px; cursor: pointer"
                @click="tab = 'qual'"
              >
                Alle anzeigen
              </button>
            </div>
            <ul
              class="pt-col m-0 g-10"
              style="list-style: none; padding: 10px 20px 14px"
            >
              <li
                v-for="g in ulGroups"
                :key="g.level"
                class="pt-col g-4"
              >
                <span
                  class="pt-flex g-8"
                  style="justify-content: space-between"
                ><span :style="`font-family: var(--font-mono); font-size: 10px; letter-spacing: 0.06em; padding: 1px 6px; border-radius: 2px; ${g.style}`">{{ g.title }}</span><span class="eu-mono c-muted t-12">{{ g.count }}</span></span>
                <span class="c-soft t-13">{{ g.roles.map(r => r.name + (r.source ? ' (Regel)' : '')).join(', ') }}</span>
              </li>
              <li
                v-if="!ulGroups.length"
                class="c-dim t-13"
              >
                Keine Freigaben eingetragen.
              </li>
            </ul>
          </section>
        </div>
      </div>

      <!-- Einsätze -->
      <section
        v-else-if="tab === 'ops'"
        class="eu-card"
        style="overflow-x: auto"
      >
        <table
          class="t-14"
          style="width: 100%; border-collapse: collapse; min-width: 720px"
        >
          <thead>
            <tr
              class="eu-mono c-dim t-11"
              style="text-align: left; letter-spacing: 0.08em"
            >
              <th
                scope="col"
                class="fw-500"
                style="padding: 12px 20px"
              >
                DATUM
              </th>
              <th
                scope="col"
                class="fw-500"
                style="padding: 12px"
              >
                EINSATZ
              </th>
              <th
                scope="col"
                class="fw-500"
                style="padding: 12px"
              >
                KARTE
              </th>
              <th
                scope="col"
                class="fw-500"
                style="padding: 12px"
              >
                ROLLE
              </th>
              <th
                scope="col"
                class="fw-500"
                style="padding: 12px 20px 12px 12px"
              >
                BEREICH
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="o in d.ops"
              :key="o.id"
              style="border-top: 1px solid var(--line)"
            >
              <td
                class="eu-mono c-muted t-12"
                style="padding: 9px 20px; white-space: nowrap"
              >
                {{ fmtDay(o.date) }}
              </td>
              <td style="padding: 9px 12px">
                {{ o.title }}
              </td>
              <td
                class="c-muted"
                style="padding: 9px 12px"
              >
                {{ o.mapName ?? '—' }}
              </td>
              <td style="padding: 9px 12px">
                {{ o.role ?? '—' }}
              </td>
              <td
                class="c-muted"
                style="padding: 9px 20px 9px 12px"
              >
                {{ o.area ?? '—' }}
              </td>
            </tr>
          </tbody>
        </table>
        <p
          v-if="!d.ops.length"
          class="c-dim m-0"
          style="padding: 16px 20px"
        >
          Noch keine Einsätze erfasst.
        </p>
      </section>

      <!-- Feedback -->
      <section
        v-else-if="tab === 'fb'"
        aria-label="Feedback von Mitgliedern"
        class="eu-card"
      >
        <div
          class="pt-divider pt-wrap pt-center g-8"
          style="padding: 12px 20px; justify-content: space-between"
        >
          <span class="pt-label c-muted">FEEDBACK VON MITGLIEDERN</span>
        </div>
        <p
          class="c-dim m-0"
          style="padding: 16px 20px"
        >
          Noch kein Feedback. Feedback an Personen kommt mit der Ausbaustufe „AAR, Zeiten &amp; Feedback“.
        </p>
      </section>

      <!-- Dienstakte (DO-07) -->
      <section
        v-else-if="tab === 'akte' && d.records"
        class="eu-card"
        data-testid="records"
      >
        <div
          class="pt-card-head pt-wrap pt-center g-10"
          style="justify-content: space-between"
        >
          <span class="pt-label c-dim">DIENSTAKTE</span>
          <span class="pt-wrap g-6">
            <span
              v-for="k in legend"
              :key="k"
              :style="`font-family: var(--font-mono); font-size: 10px; padding: 2px 6px; border-radius: 2px; ${KIND_STYLE[k]}`"
            >{{ k }}</span>
          </span>
        </div>
        <ol
          class="m-0"
          style="list-style: none; padding: 16px 20px 8px 28px; border-left: 0"
        >
          <li
            v-for="r in d.records"
            :key="r.id"
            class="pt-divider t-14"
            style="position: relative; padding: 10px 0"
          >
            <span :style="`position: absolute; left: -16px; top: 15px; width: 8px; height: 8px; border-radius: 50%; background: ${KIND_DOT[r.kind] ?? '#3A4150'}`" />
            <div
              class="pt-wrap"
              style="gap: 6px 12px; align-items: baseline"
            >
              <span
                class="eu-mono c-muted t-12"
                style="flex: 0 0 88px"
              >{{ fmtDay(r.date) }}</span>
              <span style="flex: 0 0 128px"><span :style="`font-family: var(--font-mono); font-size: 10px; padding: 2px 6px; border-radius: 2px; ${KIND_STYLE[r.kind] ?? S.dim}`">{{ r.kind }}</span></span>
              <span style="flex: 1 1 260px; min-width: 0">{{ r.text }}<template v-if="r.comment"> – {{ r.comment }}</template><span
                v-if="r.by"
                class="c-muted"
              > · durch {{ r.by }}</span></span>
            </div>
          </li>
        </ol>
        <p
          v-if="!d.records.length"
          class="c-muted t-13 m-0"
          style="padding: 8px 20px 16px"
        >
          Für dieses Mitglied gibt es noch keine Einträge.
        </p>
        <p
          v-else
          class="c-muted t-13 m-0"
          style="padding: 8px 20px 16px"
        >
          Quelle: Personalakten 2.0, ergänzt um Änderungen im Portal. Die Dienstakte sieht nur, wer „Sanktionen in Dienstakten einsehen“ hat.
        </p>
        <p
          v-if="d.access.self"
          class="c-muted t-13"
          style="margin: 0 20px 16px"
        >
          Das ist deine eigene Akte: Du kannst sie nur lesen. Korrekturen, Sanktionen und Rücknahmen macht jemand anderes mit der passenden Funktion.
        </p>
        <p
          v-else-if="d.access.admin"
          class="c-muted t-13"
          style="margin: 0 20px 16px"
        >
          Rang, Dienstposten, Slotfreigaben, Stunden und Akteneinträge änderst du im Tab „Verwaltung“.
        </p>
      </section>

      <!-- Qualifikationen & Slots -->
      <div
        v-else-if="tab === 'qual'"
        class="pt-col g-20"
      >
        <section
          aria-label="Überblick"
          class="eu-card g-12"
          style="padding: 16px 20px; display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr))"
        >
          <div
            v-for="q in [{ l: 'Einsatzzeit', v: `${fmt1(d.totals.operationHours)} h` }, { l: 'Ausbildungszeit', v: `${fmt1(d.totals.trainingHours)} h` }, { l: 'Einsätze', v: String(d.totals.operations) }, { l: 'Besuchte Ausbildungen', v: String(d.totals.trainings) }]"
            :key="q.l"
            style="min-width: 120px"
          >
            <div class="pt-label c-dim">
              {{ q.l }}
            </div>
            <div style="font-family: var(--font-display); font-weight: 700; font-size: 26px">
              {{ q.v }}
            </div>
          </div>
        </section>
        <section
          aria-label="Slotfreigaben"
          class="eu-card"
          style="margin-bottom: 0"
        >
          <div
            class="pt-card-head pt-wrap g-8"
            style="justify-content: space-between"
          >
            <span class="pt-label c-muted">SLOTFREIGABEN</span><span class="c-muted t-12">{{ ulNone }} Rollen ohne Freigabe (nur durch den Zeus slotbar)</span>
          </div>
          <div
            class="pt-col"
            style="padding: 14px 20px 18px; gap: 14px"
          >
            <div
              v-for="g in ulGroups"
              :key="g.level"
              class="g-12"
              style="display: grid; grid-template-columns: 170px minmax(0, 1fr); align-items: start"
            >
              <span
                class="pt-col"
                style="gap: 2px"
              ><span :style="`align-self: flex-start; font-family: var(--font-mono); font-size: 10px; letter-spacing: 0.06em; padding: 2px 7px; border-radius: 2px; ${g.style}`">{{ g.title }}</span><span class="c-muted t-12">{{ g.count }} Rollen</span></span>
              <span class="pt-wrap g-6"><span
                v-for="r in g.roles"
                :key="r.id"
                :title="r.hint"
                class="t-13"
                style="padding: 3px 9px; border-radius: 3px; border: 1px solid var(--line-strong); background: var(--bg)"
              >{{ r.name }}<span
                v-if="r.source"
                class="eu-mono c-rule t-10"
                style="margin-left: 6px"
              >REGEL</span></span></span>
            </div>
            <p
              v-if="!ulGroups.length"
              class="c-dim t-13 m-0"
            >
              Keine Freigaben eingetragen.
            </p>
          </div>
        </section>
        <p class="c-muted t-13 m-0">
          Der Stundennachweis je Bereich folgt mit der Ausbaustufe „Zeiten“.
        </p>
      </div>

      <!-- Interne Notizen (DO-09) -->
      <section
        v-else-if="tab === 'notes' && d.notes"
        aria-label="Interne Notizen"
        style="max-width: 900px; background: var(--surface-200); border: 1px solid var(--line); border-radius: 4px; border-color: #5C4A1E"
        data-testid="notes"
      >
        <div
          class="pt-card-head pt-flex g-8"
          style="justify-content: space-between"
        >
          <span
            class="pt-label"
            style="color: #E8C468"
          >INTERNE NOTIZEN</span><span class="c-muted t-12">nur mit Berechtigung sichtbar</span>
        </div>
        <ul
          class="m-0"
          style="list-style: none; padding: 6px 0"
        >
          <li
            v-for="n in d.notes"
            :key="n.id"
            class="pt-divider t-14 pt-flex g-8"
            style="padding: 10px 20px; justify-content: space-between; align-items: flex-start"
          >
            <span><span style="white-space: pre-line">{{ n.text }}</span><br><span class="eu-mono c-muted t-11">{{ fmtDay(String(n.at)) }} · {{ n.by ?? '—' }}</span></span>
            <button
              type="button"
              class="pt-btn-x"
              :aria-label="`Notiz vom ${fmtDay(String(n.at))} löschen`"
              title="Löschen"
              :disabled="busy === `note-${n.id}`"
              @click="deleteNote(n.id)"
            >
              ×
            </button>
          </li>
        </ul>
        <p
          v-if="!d.notes.length"
          class="c-dim t-13 m-0"
          style="padding: 4px 20px 10px"
        >
          Keine Notizen.
        </p>
        <div
          class="pt-col g-8"
          style="padding: 10px 20px 16px"
        >
          <textarea
            v-model="noteText"
            rows="2"
            aria-label="Neue Notiz"
            maxlength="5000"
            placeholder="Notiz hinzufügen …"
            class="pt-control t-14"
            style="padding: 8px 10px; background: var(--bg); font-family: inherit; resize: vertical"
          />
          <div>
            <button
              type="button"
              class="pt-control t-14"
              style="min-height: 36px; padding: 0 14px; background: transparent; cursor: pointer"
              :disabled="busy === 'note' || !noteText.trim()"
              @click="addNote"
            >
              Notiz speichern
            </button>
          </div>
        </div>
      </section>

      <!-- Verwaltung (DO-10) -->
      <div
        v-else-if="tab === 'adm' && d.access.admin"
        class="pt-col g-16"
        data-testid="admin"
      >
        <div
          class="pt-wrap g-16"
          style="align-items: flex-start"
        >
          <section
            v-if="d.access.can.discord && d.discord"
            class="eu-card"
            style="flex: 1 1 380px; min-width: 0"
            data-testid="admin-discord"
          >
            <div
              class="pt-divider"
              style="padding: 12px 18px"
            >
              <span class="pt-label c-muted">DISCORD-KONTO</span>
            </div>
            <div
              class="pt-col"
              style="padding: 16px 18px; gap: 14px"
            >
              <template v-if="d.discord.linked">
                <div
                  class="pt-flex pt-center g-12"
                  style="padding: 12px 14px; border: 1px solid var(--line-strong); border-radius: 4px; background: var(--bg)"
                >
                  <span
                    aria-hidden="true"
                    class="pt-flex pt-center"
                    style="width: 40px; height: 40px; flex: none; border-radius: 4px; background: var(--discord); justify-content: center"
                  ><img
                    src="/img/discord/discord-symbol-white.svg"
                    alt=""
                    width="24"
                    height="18"
                    style="display: block; width: 24px; height: 18px"
                  ></span>
                  <span
                    class="pt-col"
                    style="min-width: 0"
                  ><span
                    class="fw-600"
                    style="overflow-wrap: anywhere"
                  >{{ d.discord.displayName || '—' }}</span><span
                    class="eu-mono c-muted t-12"
                    style="overflow-wrap: anywhere"
                  >ID {{ d.discord.externalId }}</span><span class="c-muted t-12">{{ d.discord.confirmed ? 'bestätigt' : 'Bestätigung bei der nächsten Anmeldung' }}{{ d.discord.linkedAt ? ` · verbunden ${fmtDay(String(d.discord.linkedAt))}` : '' }}</span></span>
                </div>
                <div v-if="!askUnlink">
                  <button
                    type="button"
                    class="pt-btn-quiet c-danger t-12 fw-600"
                    style="min-height: 36px; padding: 0 12px; border-radius: 3px"
                    @click="askUnlink = true"
                  >
                    Verbindung lösen
                  </button>
                </div>
                <div
                  v-else
                  role="alert"
                  class="pt-col g-10"
                  style="padding: 12px 14px; border: 1px solid var(--danger-text); border-radius: 4px; background: rgba(242,160,160,0.10)"
                >
                  <span class="c-ink t-13">Verbindung wirklich lösen? {{ d.header.callsign }} kann sich danach erst wieder anmelden, wenn ein Konto zugeordnet ist.</span>
                  <span class="pt-flex g-8"><button
                    type="button"
                    class="c-danger t-12 fw-600"
                    style="min-height: 36px; padding: 0 12px; border-radius: 3px; border: 1px solid var(--danger-text); background: transparent; cursor: pointer"
                    :disabled="busy === 'discord'"
                    @click="unlinkDiscord"
                  >Ja, lösen</button><button
                    type="button"
                    class="c-ink t-12"
                    style="min-height: 36px; padding: 0 12px; border-radius: 3px; border: 1px solid var(--line-strong); background: var(--bg); cursor: pointer"
                    @click="askUnlink = false"
                  >Abbrechen</button></span>
                </div>
              </template>
              <p
                v-else
                class="c-muted t-13 m-0"
                style="padding: 12px 14px; border: 1px dashed var(--line-strong); border-radius: 4px"
              >
                Mit dieser Akte ist kein Discord-Konto verbunden. {{ d.header.callsign }} kann sich erst anmelden, wenn eins zugeordnet ist.
              </p>
              <form
                class="pt-col g-10"
                style="padding-top: 12px; border-top: 1px solid var(--line)"
                @submit.prevent="linkDiscord"
              >
                <span class="t-13 fw-600">{{ d.discord.linked ? 'Anderes Konto zuordnen' : 'Konto zuordnen' }}</span>
                <div
                  class="pt-wrap g-10"
                  style="align-items: flex-end"
                >
                  <label
                    class="c-muted t-13 pt-flex g-6"
                    style="flex-direction: column; flex: 1 1 200px"
                  >Discord-ID *<input
                    v-model="discordId"
                    type="text"
                    inputmode="numeric"
                    name="discordId"
                    placeholder="17–20 Ziffern"
                    class="pt-control eu-mono t-13"
                    :style="ctl"
                  ></label>
                </div>
                <p class="c-muted t-12 m-0">
                  Die Person bestätigt die Zuordnung bei ihrer nächsten Anmeldung.
                </p>
                <div>
                  <button
                    type="submit"
                    :disabled="busy === 'discord' || !discordId.trim()"
                    :style="btnPrimary"
                  >
                    Zuordnen
                  </button>
                </div>
              </form>
            </div>
          </section>

          <section
            v-if="d.access.can.career && d.admin"
            class="eu-card"
            style="flex: 1 1 380px; min-width: 0"
            data-testid="admin-assignment"
          >
            <div
              class="pt-divider"
              style="padding: 12px 18px"
            >
              <span class="pt-label c-muted">LAUFBAHN &amp; DIENSTPOSTEN</span>
            </div>
            <div
              class="pt-col g-12"
              style="padding: 16px 18px"
            >
              <div
                class="pt-wrap g-10"
                style="align-items: flex-end"
              >
                <label
                  class="c-muted t-13 pt-flex g-6"
                  style="flex-direction: column; flex: 1 1 160px"
                >Laufbahn (eine)<select
                  v-model="assign.careerId"
                  name="careerId"
                  class="pt-control t-14"
                  :style="ctl"
                  @change="confirmIssues = null"
                >
                  <option
                    v-for="c in d.admin.careers"
                    :key="c.id"
                    :value="String(c.id)"
                  >{{ c.name }}</option>
                </select></label>
                <label
                  class="c-muted t-13 pt-flex g-6"
                  style="flex-direction: column; flex: 1 1 180px"
                >Organisationseinheit<select
                  v-model="assign.orgUnitId"
                  name="orgUnitId"
                  class="pt-control t-14"
                  :style="ctl"
                >
                  <option value="">Ohne Zuordnung</option>
                  <option
                    v-for="u in d.admin.orgUnits.filter(x => x.kind !== 'unassigned')"
                    :key="u.id"
                    :value="String(u.id)"
                  >{{ u.name }}</option>
                </select></label>
              </div>
              <fieldset
                class="pt-col m-0 g-6"
                style="padding: 0; border: none"
              >
                <legend
                  class="c-muted t-13"
                  style="padding: 0 0 6px"
                >
                  Dienstposten (mehrere möglich)
                </legend>
                <div class="pt-wrap g-6">
                  <button
                    v-for="p in d.admin.posts"
                    :key="p.id"
                    type="button"
                    :aria-pressed="assign.postIds.includes(p.id)"
                    :data-testid="`post-${p.name}`"
                    :style="`min-height: 36px; padding: 0 12px; border-radius: 4px; font-size: 13px; font-weight: 600; cursor: pointer; display: inline-flex; flex-direction: column; align-items: flex-start; justify-content: center; gap: 1px; ${postStyle(assign.postIds.includes(p.id))}`"
                    @click="togglePost(p.id)"
                  >
                    <span>{{ assign.postIds.includes(p.id) ? '✓ ' : '' }}{{ p.name }}</span>
                    <span
                      v-if="assign.postIds.includes(p.id) && postIssues(p).length"
                      class="c-warn t-10 fw-500"
                    >Voraussetzung: {{ postIssues(p).join(', ') }}</span>
                  </button>
                </div>
                <p class="c-muted t-12 m-0">
                  Dienstposten mit Einheit (z. B. B1 · Verwaltung) setzen das Mitglied automatisch ins Organigramm. Fehlen Voraussetzungen, kann trotzdem vergeben werden (mit Bestätigung).
                </p>
              </fieldset>
              <div
                class="pt-wrap g-10"
                style="align-items: flex-end"
              >
                <label class="eu-field">Wirksam ab<input
                  v-model="assign.date"
                  type="date"
                  name="date"
                  class="pt-control t-14"
                  :style="ctl"
                ></label>
                <label
                  class="c-muted t-13 pt-flex g-6"
                  style="flex-direction: column; flex: 1 1 200px"
                >Bemerkung<input
                  v-model="assign.note"
                  type="text"
                  name="note"
                  maxlength="2000"
                  placeholder="z. B. Berufung zum Kompaniefeldwebel"
                  class="pt-control t-14"
                  :style="ctl"
                ></label>
              </div>
              <p class="c-muted t-12 m-0">
                Welche Rechte Laufbahn und Dienstposten mitbringen, legen Superuser im Adminpanel fest.
              </p>
              <div
                v-if="confirmIssues"
                role="alert"
                class="pt-col g-10"
                style="padding: 12px 14px; border: 1px solid var(--warn); border-radius: 4px; background: rgba(217,119,6,0.16)"
              >
                <span class="c-ink t-13">Voraussetzungen nicht erfüllt: {{ confirmIssues.join('; ') }}</span>
              </div>
              <div class="pt-flex g-8">
                <button
                  v-if="!confirmIssues"
                  type="button"
                  :disabled="busy === 'assign'"
                  :style="btnPrimary"
                  @click="saveAssignment(false)"
                >
                  Änderungen eintragen
                </button>
                <template v-else>
                  <button
                    type="button"
                    :disabled="busy === 'assign'"
                    :style="btnPrimary"
                    @click="saveAssignment(true)"
                  >
                    Trotzdem vergeben
                  </button>
                  <button
                    type="button"
                    class="pt-btn t-13 fw-600"
                    style="min-height: 40px; padding: 0 14px; border-radius: 4px"
                    @click="confirmIssues = null"
                  >
                    Abbrechen
                  </button>
                </template>
              </div>
            </div>
          </section>
        </div>

        <section
          v-if="d.access.can.unlock"
          aria-label="Slotfreigaben bearbeiten"
          class="eu-card"
          data-testid="admin-unlocks"
        >
          <div
            class="pt-divider pt-wrap g-8"
            style="padding: 12px 18px; justify-content: space-between"
          >
            <span class="pt-label c-muted">SLOTFREIGABEN</span><span class="c-muted t-12">{{ ulChanged.length }} geändert</span>
          </div>
          <div
            class="pt-col g-12"
            style="padding: 16px 18px"
          >
            <div
              class="c-muted t-12 pt-wrap"
              style="gap: 6px 16px"
            >
              <span><strong class="c-muted">–</strong> keine</span><span><strong class="c-gold">2nd / 1st</strong> fest ab 2nd / 1st UP</span><span><strong class="c-ok">Frei</strong> freigeschaltet</span><span><strong class="c-danger">✕</strong> verboten</span>
            </div>
            <div
              class="g-12"
              style="display: grid; grid-template-columns: repeat(auto-fill, minmax(340px, 1fr))"
            >
              <section
                v-for="a in d.areas"
                :key="a.id"
                :aria-label="a.name"
                style="border: 1px solid var(--line); border-radius: 4px; background: var(--surface-100)"
              >
                <div
                  class="pt-divider pt-flex g-8"
                  style="padding: 8px 12px; justify-content: space-between; align-items: baseline"
                >
                  <span class="c-ink t-13 fw-600">{{ a.name }}</span>
                </div>
                <div
                  v-for="r in a.roles"
                  :key="r.id"
                  :style="`display: flex; align-items: center; gap: 8px; padding: 5px 12px; border-top: 1px solid #1B1F27; ${(ulDraft[r.id] ?? null) !== (r.level ?? null) ? 'background: var(--accent-soft);' : ''}`"
                >
                  <span
                    :title="r.name"
                    class="c-ink t-13"
                    style="flex: 1 1 auto; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis"
                  >{{ r.name }}</span>
                  <span
                    role="group"
                    :aria-label="`Freigabe ${r.name}`"
                    style="flex: none; display: inline-flex"
                  ><button
                    v-for="(sg, i) in SEG"
                    :key="sg.label"
                    type="button"
                    :aria-pressed="(ulDraft[r.id] ?? null) === sg.value"
                    :aria-label="`${r.name}: ${sg.title}`"
                    :title="sg.title"
                    :style="`position: relative; min-width: 36px; min-height: 28px; padding: 0 6px; margin-left: -1px; border: 1px solid; font-family: var(--font-mono); font-size: 11px; cursor: pointer; ${segStyle(i, sg, (ulDraft[r.id] ?? null) === sg.value)}`"
                    @click="ulDraft[r.id] = sg.value"
                  >{{ sg.label }}</button></span>
                </div>
              </section>
            </div>
            <div
              class="pt-wrap g-10"
              style="align-items: flex-end"
            >
              <label
                class="c-muted t-13 pt-flex g-6"
                style="flex-direction: column; flex: 1 1 260px"
              >Bemerkung<input
                v-model="ulNote"
                type="text"
                maxlength="500"
                placeholder="z. B. Sanitäter-Ausbildung bestanden"
                class="pt-control"
                style="min-height: 40px; padding: 0 10px; background: var(--bg); font-size: 14px"
              ></label>
              <button
                type="button"
                :disabled="busy === 'unlock'"
                :style="btnPrimary"
                @click="saveUnlocks"
              >
                Freigaben speichern
              </button>
            </div>
            <p class="c-muted t-12 m-0">
              Ohne Freigabe kann sich das Mitglied nicht selbst eintragen – der Zeus kann es trotzdem einteilen.
            </p>
          </div>
        </section>

        <p
          v-if="d.access.can.rank || d.access.can.hours || d.access.can.records || d.access.can.sanction"
          class="c-muted t-13 m-0"
        >
          Rang, besondere Zeiten, Akteneinträge und Sanktionen folgen mit den Ausbaustufen „Zeiten“ und „Beförderung &amp; Sanktionen“.
        </p>
      </div>
    </div>
  </PortalPage>
</template>
