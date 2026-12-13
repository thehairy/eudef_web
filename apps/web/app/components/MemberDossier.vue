<script setup lang="ts">
/*
 * Dossier einer Person (04 Profil / Dossier, DO-01 ff.), aufgebaut wie die Demo (Panel.dc.html, „04 PROFIL / DOSSIER“).
 * Der Server liefert nur, was der Betrachter sehen darf; die Reiter folgen denselben Regeln (dossierAccess in @eudef/domain).
 * Beförderungsstand, Dienstakte mit Korrektur, Sanktionen, Matrix und die Formulare der Verwaltung liegen in components/dossier.
 */
import { berlinDate, fmtHours, isTechcheckStep, postRequirementIssues } from '@eudef/domain'
import { apiError, chip, fmtAgo, fmtDay, fmtWhen } from '~/utils/format'

const props = defineProps<{ memberId: number }>()
const toast = useToast()
const router = useRouter()
function goBack() {
  if (import.meta.client && window.history.state?.back) router.back()
  else navigateTo('/portal/mitglieder')
}
const { data, refresh, error } = await useFetch(() => `/api/members/${props.memberId}`)

type Tab = 'ov' | 'ops' | 'fb' | 'akte' | 'qual' | 'ausb' | 'notes' | 'anw' | 'adm'
const route = useRoute()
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

/* Zuletzt aktiv: Herkunft, „Als aktiv markieren“, Anschreiben (Recht person.activity) */
const todayDay = berlinDate(new Date())
const activityVia = computed(() => {
  const a = d.value?.header.activity
  if (!a || !d.value?.header.lastActiveOn) return ''
  if (a.via === 'operation') return 'Einsatz'
  if (a.via === 'signup') return 'Rückmeldung zu einer Mission'
  if (a.marked && berlinDate(new Date(a.marked.at)) === d.value.header.lastActiveOn) return `von Hand markiert${a.marked.by ? ` (${a.marked.by})` : ''}`
  return 'Eintrag in der Mitgliederliste'
})
const contactOpen = ref(false)

/* Zuletzt im Portal (WUN-48): Stand beim Laden, Online-Status jede Minute aus dem gemeinsamen Portal-Stand */
const { byId: livePresence, data: livePresenceData } = usePortalPresence()
/** „vor 12 Min.“, „vor 3 Std.“, danach in Tagen (Datum und Uhrzeit stehen schon davor) */
function portalAgo(at: string | Date) {
  const days = Math.floor((Date.now() - new Date(at).getTime()) / 86_400_000)
  return days < 1 ? fmtAgo(at) : `vor ${days} ${days === 1 ? 'Tag' : 'Tagen'}`
}
const portal = computed(() => {
  const h = d.value?.header
  if (!h) return null
  const live = livePresenceData.value ? livePresence.value.get(h.id) : undefined
  const state = livePresenceData.value ? (live?.state ?? 'offline') : h.portal.state
  return { state, lastSeenAt: h.portal.lastSeenAt, idleSince: live?.lastActiveAt ?? h.portal.lastActiveAt }
})
const contactTarget = computed(() => {
  const h = d.value!.header
  return {
    id: h.id,
    callsign: h.callsign,
    lastActiveOn: h.lastActiveOn,
    days: h.lastActiveOn ? Math.round((Date.parse(`${todayDay}T00:00:00Z`) - Date.parse(`${h.lastActiveOn}T00:00:00Z`)) / 86_400_000) : null,
    discord: h.activity.discord,
    lastContact: h.activity.lastContact,
  }
})
const exemptOpen = ref(false)
const unexempt = () => act('exempt', () => $fetch(`/api/members/${props.memberId}/activity-exempt`, { method: 'POST', body: { exempt: false } }), 'Wieder einbezogen.')
const markActive = () => act('active', () => $fetch(`/api/members/${props.memberId}/active`, { method: 'POST' }), 'Als aktiv markiert (heute).')

/* Feedback an die Person löschen (nur Superuser) */
const fbDel = ref<number | null>(null)
const fbBusy = computed(() => busy.value === 'fb-del')
async function deletePfb(id: number) {
  if (await act('fb-del', () => $fetch(`/api/feedback/${id}`, { method: 'DELETE' }), 'Feedback gelöscht.')) fbDel.value = null
}

/* ---------- Kopf ---------- */
const stripe = computed(() => (d.value?.header.orgUnit && d.value.header.orgUnit.kind !== 'unassigned' ? d.value.header.orgUnit.color : 'var(--accent)'))
const oeStyle = computed(() => (d.value?.header.orgUnit && d.value.header.orgUnit.kind !== 'unassigned' ? chip(d.value.header.orgUnit.color) : undefined))
const fmtH = (h: number) => `${Math.round(h)} h`
const fmt1 = (h: number) => h.toLocaleString('de-DE', { maximumFractionDigits: 1 })
const kpis = computed(() => {
  const t = d.value?.totals
  if (!t) return []
  return [
    { label: 'EINSÄTZE', value: String(t.operations) },
    { label: 'GESPIELTE STUNDEN', value: fmtH(t.playedHours) },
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
    fb: `Feedback (${x.personFeedback?.length ?? 0})`,
    akte: 'Dienstakte',
    qual: 'Qualifikationen & Slots',
    ausb: 'Ausbildungen',
    notes: `Interne Notizen (${x.notes?.length ?? 0})`,
    anw: 'Anwesenheit',
    adm: 'Verwaltung',
  }
  return (x.access.tabs as Tab[]).map(t => ({ key: t, label: label[t] }))
})
/* Direkt auf einen Reiter springen, z. B. /portal/profil?tab=anw vom Dashboard */
watch(() => [route.query.tab, d.value?.access.tabs] as const, ([q, list]) => {
  if (typeof q === 'string' && (list as string[] | undefined)?.includes(q)) tab.value = q as Tab
}, { immediate: true })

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
  if (l.status === 'approved' && !l.toOn) return { label: 'AKTIV', variant: 'pending' } as const
  if (l.status === 'approved') return { label: 'BESTÄTIGT', variant: 'ok' } as const
  if (l.status === 'rejected') return { label: 'ABGELEHNT', variant: 'danger' } as const
  return { label: 'OFFEN', variant: 'pending' } as const
}

/* Bestätigten Urlaub zurücknehmen (noch nicht begonnen) oder vorzeitig beenden; Server prüft dieselben Regeln (leaveEndPlan) */
const leaveToday = berlinDate(new Date())
const endingLeave = ref<number | null>(null)
const leaveReturnOn = ref(leaveToday)
const leaveEndable = (l: { status: string, toOn: string | null }) => l.status === 'approved' && (!l.toOn || l.toOn >= leaveToday)
const leaveStarted = (l: { fromOn: string | null }) => !l.fromOn || l.fromOn < leaveToday
function startEndLeave(id: number) {
  endingLeave.value = id
  leaveReturnOn.value = leaveToday
}
async function endLeave(l: { id: number, fromOn: string | null }) {
  const returnOn = leaveStarted(l) ? leaveReturnOn.value : leaveToday
  let result = ''
  const ok = await act(`leave-${l.id}`, async () => {
    result = (await $fetch(`/api/leave/${l.id}/end`, { method: 'POST', body: { returnOn } })).result
  })
  if (!ok) return
  endingLeave.value = null
  toast.add({ title: result === 'cancel' ? 'Urlaub zurückgenommen.' : 'Urlaub beendet.', color: 'success' })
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
  { level: 'X', title: 'FREIGESCHALTET', variant: 'ok' },
  { level: '1', title: 'FEST AB 1st UP', variant: 'pending' },
  { level: '2', title: 'FEST AB 2nd UP', variant: 'pending' },
  { level: 'N', title: 'VERBOTEN', variant: 'danger' },
] as const
const allRoles = computed(() => (d.value?.areas ?? []).flatMap(a => a.roles))
const ulGroups = computed(() => UL_GROUPS.map((g) => {
  const roles = allRoles.value.filter(r => r.level === g.level)
  return { ...g, roles, count: roles.length }
}).filter(g => g.count))
const ulNone = computed(() => allRoles.value.filter(r => !r.level).length)
/** Detailansicht je Bereich wie in Verwaltung → Slotfreigaben, nur zum Ansehen */
const ulDetail = ref(false)

/* ---------- Stunden (DO-05, DO-08) und Feedback an die Person (DO-06) ---------- */
const openArea = ref<number | null>(null)
const openRole = ref<string | null>(null)
const fbGive = ref(false)
const TRAIN_KIND: Record<string, string> = { training: 'Ausbildung', trainer: 'Ausbilder', extra: 'Zusatz', special: 'Besondere Zeit' }

/* ---------- Verwaltung: besondere Zeit, Stichtag (DO-18, ZR-12) ---------- */
const hForm = reactive({ kind: 'operation' as 'operation' | 'training', areaId: '' as number | '', hours: '', reason: '' })
async function bookHours() {
  const h = Number.parseFloat(hForm.hours.replace(',', '.').replace('+', ''))
  if (!hForm.areaId || !Number.isFinite(h) || !h) {
    toast.add({ title: 'Bitte Bereich und Stunden angeben, z. B. +4 oder -2,5.', color: 'error' })
    return
  }
  if (await act('hours', () => $fetch(`/api/members/${props.memberId}/hours`, { method: 'POST', body: { op: 'special', kind: hForm.kind, areaId: hForm.areaId, hours: h, reason: hForm.reason } }), 'Zeit gebucht.')) Object.assign(hForm, { hours: '', reason: '' })
}
const lpDate = ref('')
async function setLp() {
  if (await act('lp', () => $fetch(`/api/members/${props.memberId}/hours`, { method: 'POST', body: { op: 'promotionDate', day: lpDate.value } }), 'Stichtag gesetzt.')) lpDate.value = ''
}

/* ---------- Aufnahme (MG-08, MG-09) ---------- */
const toggleStep = (stepId: number, done: boolean) => act(`step-${stepId}`, () => $fetch(`/api/members/${props.memberId}/onboarding`, { method: 'POST', body: { stepId, done } }))
const takeOver = () => act('takeover', () => $fetch(`/api/members/${props.memberId}/takeover`, { method: 'POST' }), 'In die Mannschaft übernommen.')
const STEP = 'inline-flex size-6.5 flex-none items-center justify-center rounded-md border text-[14px] font-semibold'
const stepClass = (done: boolean) => done ? 'border-[rgba(127,209,174,0.55)] bg-[rgba(127,209,174,0.10)] text-ok-text' : 'border-line-control bg-transparent text-ink-dim'

/* ---------- Kopf: Wiederaufnahme (MG-11, DO-03) ---------- */
const reinstate = () => act('reinstate', () => $fetch(`/api/members/${props.memberId}/reinstate`, { method: 'POST' }), 'Wieder aufgenommen.')

/* ---------- Notizen (DO-09) ---------- */
const noteText = ref('')
async function addNote() {
  if (!noteText.value.trim()) return
  if (await act('note', () => $fetch(`/api/members/${props.memberId}/notes`, { method: 'POST', body: { text: noteText.value } }), 'Notiz gespeichert.')) noteText.value = ''
}
const deleteNote = (id: number) => act(`note-${id}`, () => $fetch(`/api/members/${props.memberId}/notes/${id}`, { method: 'DELETE' }))

/* ---------- Techcheck (als interne Notiz) ---------- */
const techOpen = ref(false)
function openTechcheck() {
  tab.value = 'notes'
  techOpen.value = true
}
/* Vom bestätigten Gesprächstermin: ?tab=notes&techcheck=1 öffnet das Formular */
watch(() => [route.query.techcheck, d.value?.techcheck] as const, ([q, setup]) => {
  if (q === '1' && setup) openTechcheck()
}, { immediate: true })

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
  for (const r of roles) ulDraft[r.id] = r.own as Level
}, { immediate: true })
const ulChanged = computed(() => allRoles.value.filter(r => (ulDraft[r.id] ?? null) !== (r.own ?? null)))
/** Segment, das eine Regel freischaltet (wirksame Stufe aus der Regel), solange nicht genau diese Stufe selbst gewählt ist */
function isRuleSeg(r: { id: number, level: string | null, rule: string | null }, seg: typeof SEG[number]) {
  return !!r.rule && seg.value === r.level && (ulDraft[r.id] ?? null) !== seg.value
}
/** Segment „Frei“ einer Rolle mit Grundfreigabe (für jedes Mitglied freigeschaltet), solange keine eigene Stufe gewählt ist */
function isBaseSeg(r: { id: number, base: boolean }, seg: typeof SEG[number]) {
  return r.base && seg.value === 'X' && (ulDraft[r.id] ?? null) === null
}
/** Segment „✕“ einer für alle gesperrten Rolle, solange keine eigene Stufe (Ausnahme) gewählt ist */
function isLockSeg(r: { id: number, lockedAll: boolean }, seg: typeof SEG[number]) {
  return r.lockedAll && seg.value === 'N' && (ulDraft[r.id] ?? null) === null
}
/** „Keine Freigabe“ nicht hervorheben, wenn eine Regel, die Grundfreigabe oder die Sperre für alle ohnehin die wirksame Stufe bestimmt */
function isOwnSeg(r: { id: number, base: boolean, lockedAll: boolean, level: string | null, rule: string | null }, seg: typeof SEG[number]) {
  const draft = ulDraft[r.id] ?? null
  return draft === seg.value && !(seg.value === null && ((!!r.rule && r.level !== null) || r.base || r.lockedAll))
}
function segStyle(i: number, seg: typeof SEG[number], on: boolean, rule = false, base = false) {
  const radius = i === 0 ? 'border-radius: 4px 0 0 4px; ' : i === SEG.length - 1 ? 'border-radius: 0 4px 4px 0; ' : 'border-radius: 0; '
  if (on) return radius + `z-index: 1; background: ${seg.bg}; color: ${seg.color}; border-color: ${seg.color}; font-weight: 500`
  if (base) return radius + `z-index: 1; background: ${seg.bg}; color: ${seg.color}; border-color: ${seg.color}; border-style: dashed; font-weight: 500`
  if (rule) return radius + 'z-index: 1; background: rgba(180,165,248,0.14); color: var(--rule-text); border-color: var(--rule-text); font-weight: 500'
  return radius + 'z-index: 0; background: var(--surface-100); color: var(--ink-dim); border-color: var(--line-strong)'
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
</script>

<template>
  <PortalPage
    title="Dossier"
    :crumb="`MITGLIEDER / ${d?.header.callsign ?? ''}`"
  >
    <EuCard
      v-if="error"
      as="div"
      class="p-6 text-ink-muted"
    >
      Dieses Dossier gibt es nicht.
    </EuCard>
    <div
      v-else-if="d"
      class="flex flex-col gap-5"
      data-testid="dossier"
    >
      <EuButton
        v-if="!d.access.self"
        variant="ghost"
        class="self-start"
        @click="goBack"
      >
        <EuGlyph name="arrow-left" /> Zurück
      </EuButton>

      <!-- Kopf (DO-02) -->
      <EuCard class="overflow-hidden">
        <div
          class="h-1.5"
          :style="{ background: stripe }"
        />
        <div
          class="flex flex-wrap items-center p-6 gap-y-6 gap-x-10"
        >
          <div
            class="flex items-center gap-5 flex-[2_1_420px] min-w-0"
          >
            <div
              class="flex items-center gap-1.5 w-24 h-28 flex-none border border-line-strong rounded-md bg-bg flex-col justify-center"
            >
              <img
                v-if="d.header.rank?.insignia"
                class="w-20 h-8.25 object-contain flex-none align-middle rounded-xs"
                :src="d.header.rank.insignia"
                :alt="`Rangabzeichen ${d.header.rank.name}`"
                :title="`Rangabzeichen ${d.header.rank.name}`"
                width="80"
                height="33"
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
              <span class="font-display font-bold text-[18px]">{{ d.header.rank?.abbr ?? '—' }}</span>
            </div>
            <div class="min-w-0">
              <EuLabel
                as="p"
                class="m-0"
              >
                DOSSIER · #{{ String(d.header.id).padStart(3, '0') }}
              </EuLabel>
              <h2
                class="mx-0 mt-1 mb-0 font-display font-bold text-[48px] leading-[1] wrap-anywhere"

                data-testid="dossier-callsign"
              >
                {{ d.header.callsign }}
              </h2>
              <p
                class="text-ink-soft mx-0 mt-2 mb-0"
              >
                {{ d.header.rank?.name ?? '—' }}
              </p>
              <div
                class="flex flex-wrap gap-1.5 mt-2"
              >
                <EuChip
                  :variant="oeStyle ? undefined : 'dim'"
                  class="normal-case"
                  :style="oeStyle"
                >
                  {{ d.header.orgUnit?.name ?? 'Ohne Zuordnung' }}
                </EuChip>
                <EuChip
                  v-for="(sf, i) in d.header.staff"
                  :key="i"
                  class="normal-case"
                  :style="chip(sf.color)"
                >
                  {{ sf.label }}
                </EuChip>
                <EuChip
                  v-if="d.header.isSuperuser"
                  variant="gold"
                  class="normal-case"
                >
                  Superuser
                </EuChip>
              </div>
              <p
                v-if="d.discord"
                class="font-mono text-[12px] flex items-center gap-2 mx-0 mt-1.5 mb-0"
              >
                <span
                  aria-hidden="true"
                  class="items-center w-5 h-5 flex-none rounded-sm bg-discord inline-flex justify-center"
                ><img
                  class="block w-3.25 h-2.5"
                  src="/img/discord/discord-symbol-white.svg"
                  alt=""
                  width="13"
                  height="10"
                ></span>
                <span
                  v-if="d.discord.linked"
                  class="text-ink-soft"
                >{{ d.discord.displayName || `ID ${d.discord.externalId}` }}</span>
                <span
                  v-else
                  class="text-warn-text"
                >Kein Discord-Konto verbunden</span>
              </p>
              <p
                v-if="d.header.plan"
                class="mt-1.5 mb-0 inline-flex items-center gap-2 rounded-sm border border-dashed border-accent px-2 py-0.75 font-mono text-[11px] text-accent-text"
                data-testid="dossier-plan"
              >
                VORGEMERKT {{ d.header.plan.text }}
              </p>
              <EuStatusChip
                :status="d.header.status"
                class="mt-2.5 block w-fit"
                data-testid="dossier-status"
              />
              <div
                v-if="d.header.dischargedOn"
                role="status"
                class="flex flex-wrap items-center mt-2.5 gap-y-2 gap-x-3 py-2 px-3 border border-danger rounded-md bg-[rgba(185,28,28,0.12)]"
              >
                <span class="text-danger-text text-[13px]">Entlassen am {{ fmtDay(d.header.dischargedOn) }}<template v-if="d.header.discharge?.by"> durch {{ d.header.discharge.by }}</template><template v-if="d.header.dischargeReason">: {{ d.header.dischargeReason }}</template>.</span>
                <EuButton
                  v-if="d.header.discharge?.canReinstate"
                  size="s"
                  :disabled="busy === 'reinstate'"
                  data-testid="reinstate"
                  @click="reinstate"
                >
                  Wieder aufnehmen
                </EuButton>
              </div>
            </div>
          </div>
          <dl
            class="text-[14px] m-0 flex-[1_1_280px] grid grid-cols-[auto_1fr] gap-y-2 gap-x-4"
          >
            <dt class="text-ink-dim">
              Laufbahn
            </dt><dd class="m-0">
              {{ d.header.career ?? '—' }}
            </dd>
            <dt class="text-ink-dim">
              Dienstposten
            </dt><dd
              class="m-0"
              data-testid="dossier-posts"
            >
              {{ d.header.posts.length ? d.header.posts.join(', ') : '—' }}
            </dd>
            <dt class="text-ink-dim">
              Eintritt
            </dt><dd class="font-mono text-[13px] m-0">
              {{ d.header.joinedOn ? fmtDay(d.header.joinedOn) : '—' }}
            </dd>
            <dt class="text-ink-dim">
              Erster erfasster Einsatz
            </dt><dd class="font-mono text-[13px] m-0">
              {{ d.header.firstOperationOn ? fmtDay(d.header.firstOperationOn) : '—' }}
            </dd>
            <dt class="text-ink-dim">
              Letzte Beförderung
            </dt><dd class="font-mono text-[13px] m-0">
              {{ d.header.lastPromotionOn ? fmtDay(d.header.lastPromotionOn) : '—' }}
            </dd>
            <dt class="text-ink-dim">
              Zuletzt aktiv
            </dt><dd
              class="m-0"
              data-testid="dossier-last-active"
            >
              <span class="font-mono text-[13px]">{{ d.header.lastActiveOn ? fmtDay(d.header.lastActiveOn) : '—' }}</span>
              <span
                v-if="activityVia"
                class="ml-1.5 text-[12px] text-ink-dim"
              >{{ activityVia }}</span>
              <span
                v-if="d.header.activity.canManage"
                class="mt-1 flex flex-wrap items-center gap-1.5"
              >
                <EuButton
                  size="s"
                  :disabled="busy === 'active' || d.header.lastActiveOn === todayDay"
                  :title="d.header.lastActiveOn === todayDay ? 'Ist heute schon aktiv' : 'Zuletzt aktiv auf heute setzen'"
                  data-testid="dossier-mark-active"
                  @click="markActive"
                >Als aktiv markieren</EuButton>
                <EuButton
                  v-if="d.header.status === 'Inaktiv' && d.header.activity.template"
                  size="s"
                  :disabled="!d.header.activity.discord"
                  :title="d.header.activity.discord ? 'Discord-Nachricht nach Vorlage schicken' : 'Ohne bestätigtes Discord-Konto geht das nicht'"
                  data-testid="dossier-contact"
                  @click="contactOpen = true"
                >Per Discord anschreiben</EuButton>
                <span
                  v-if="d.header.activity.lastContact"
                  class="text-[12px] text-ink-dim"
                >angeschrieben am {{ fmtWhen(d.header.activity.lastContact.at) }}{{ d.header.activity.lastContact.by ? ` von ${d.header.activity.lastContact.by}` : '' }}</span>
                <EuButton
                  v-if="!d.header.activity.exempt && !d.header.dischargedOn"
                  size="s"
                  variant="ghost"
                  title="Bleibt im Verband, zählt aber nicht mehr als inaktiv"
                  data-testid="dossier-exempt"
                  @click="exemptOpen = true"
                >Ausklammern</EuButton>
              </span>
              <span
                v-if="d.header.activity.exempt"
                class="mt-1 flex flex-wrap items-center gap-1.5 text-[12px] text-ink-muted"
                data-testid="dossier-exempt-info"
              >
                <span>Ausgeklammert seit {{ fmtDay(berlinDate(new Date(d.header.activity.exempt.at))) }}{{ d.header.activity.exempt.by ? ` von ${d.header.activity.exempt.by}` : '' }}{{ d.header.activity.exempt.reason ? `: ${d.header.activity.exempt.reason}` : '' }}</span>
                <EuButton
                  v-if="d.header.activity.canManage"
                  size="s"
                  :disabled="busy === 'exempt'"
                  data-testid="dossier-unexempt"
                  @click="unexempt"
                >Wieder einbeziehen</EuButton>
              </span>
              <ActivityExemptDialog
                v-if="exemptOpen"
                :member-id="d.header.id"
                :callsign="d.header.callsign"
                @close="exemptOpen = false"
                @done="exemptOpen = false; refresh()"
              />
              <InactiveContactDialog
                v-if="contactOpen && d.header.activity.template"
                :targets="[contactTarget]"
                :template="d.header.activity.template"
                @close="contactOpen = false"
                @sent="contactOpen = false; refresh()"
              />
            </dd>
            <dt class="text-ink-dim">
              Zuletzt im Portal
            </dt><dd
              v-if="portal"
              class="m-0 flex flex-wrap items-center gap-1.5"
              data-testid="dossier-last-portal"
            >
              <PresenceDot
                :state="portal.state"
                :last-seen-at="portal.lastSeenAt"
                :idle-since="portal.idleSince"
              />
              <span
                v-if="portal.state === 'online'"
                class="text-[13px] text-ok-text"
              >Gerade online</span>
              <template v-else-if="portal.state === 'idle'">
                <span class="text-[13px] text-warn-text">Im Portal, abwesend</span>
                <span
                  v-if="portal.idleSince"
                  class="text-[12px] text-ink-dim"
                >keine Eingabe seit {{ fmtAgo(portal.idleSince).replace(/^vor /, '') }}</span>
              </template>
              <template v-else-if="portal.lastSeenAt">
                <span class="font-mono text-[13px]">{{ fmtWhen(portal.lastSeenAt) }}</span>
                <span class="text-[12px] text-ink-dim">{{ portalAgo(portal.lastSeenAt) }}</span>
              </template>
              <span
                v-else
                class="text-[13px] text-ink-muted"
              >Noch nie</span>
            </dd>
            <dt class="text-ink-dim">
              Nächster Rang
            </dt><dd class="m-0">
              {{ d.header.nextRank?.name ?? '—' }}
            </dd>
          </dl>
        </div>
        <EuStats
          min="160px"
          class="rounded-none border-0 border-t"
        >
          <EuStat
            v-for="k in kpis"
            :key="k.label"
            :label="k.label"
            :value="k.value"
          />
        </EuStats>
      </EuCard>

      <!-- Aufnahme (MG-08, MG-09) -->
      <section
        v-if="d.overview.onboarding && (d.overview.onboarding.canEdit || d.access.self)"
        aria-label="Aufnahme"
        class="flex flex-col gap-2.5 bg-surface-200 border border-gold-line rounded-md py-3.5 px-5"

        data-testid="onboarding"
      >
        <div
          class="flex flex-wrap gap-2 justify-between"
        >
          <EuLabel class="text-gold-text">
            AUFNAHME · ANWÄRTER
          </EuLabel><span class="font-mono text-ink-muted text-[11px]">{{ d.overview.onboarding.done }} / {{ d.overview.onboarding.of }} erledigt</span>
        </div>
        <span class="text-ink-muted text-[12px]">{{ [d.overview.onboarding.startedOn ? `Angelegt ${fmtDay(d.overview.onboarding.startedOn)}` : '', d.overview.onboarding.recruitedBy ? `Geworben von ${d.overview.onboarding.recruitedBy}` : ''].filter(Boolean).join(' · ') }}</span>
        <ul class="list-none m-0 p-0 flex flex-col gap-1.5">
          <li
            v-for="st in d.overview.onboarding.steps"
            :key="st.id"
            class="text-[14px] flex items-center gap-2.5"
          >
            <button
              v-if="d.overview.onboarding.canEdit"
              type="button"
              :aria-pressed="!!st.doneOn"
              :aria-label="`${st.text} abhaken`"
              :disabled="busy === `step-${st.id}`"
              :class="[STEP, 'cursor-pointer', stepClass(!!st.doneOn)]"
              @click="toggleStep(st.id, !st.doneOn)"
            >
              <EuGlyph
                v-if="st.doneOn"
                name="check"
              />
            </button>
            <span
              v-else
              aria-hidden="true"
              :class="[STEP, stepClass(!!st.doneOn)]"
            ><EuGlyph
              v-if="st.doneOn"
              name="check"
            /></span>
            <span class="flex-[1_1_auto]">{{ st.text }}<button
              v-if="!st.doneOn && d.techcheck && isTechcheckStep(st.text)"
              type="button"
              class="ml-2 cursor-pointer border-0 bg-transparent p-0 text-[12px] text-accent-text underline"
              data-testid="techcheck-step-open"
              @click="openTechcheck"
            >erfassen</button></span>
            <span class="font-mono text-ink-dim text-[11px]">{{ st.doneOn ? `${fmtDay(st.doneOn)}${st.by ? ` · ${st.by}` : ''}` : 'offen' }}</span>
          </li>
        </ul>
        <EuButton
          v-if="d.overview.onboarding.canEdit && d.overview.onboarding.all"
          variant="primary"
          class="self-start"
          :disabled="busy === 'takeover'"
          @click="takeOver"
        >
          In die Mannschaft übernehmen (Rang {{ d.overview.onboarding.takeoverRank ?? 'Jäger' }})
        </EuButton>
        <span
          v-else-if="d.overview.onboarding.canEdit"
          class="text-ink-dim text-[12px]"
        >Übernahme in die Mannschaft, sobald alle Punkte erledigt sind.</span>
      </section>

      <p
        v-if="d.header.careerReady.length"
        role="note"
        class="m-0 rounded-md border border-[rgba(127,209,174,0.45)] bg-[rgba(127,209,174,0.08)] px-3.5 py-2.5 text-[13px] text-ink-soft"
        data-testid="dossier-career-ready"
      >
        <strong class="text-ok-text">Wechselbereit</strong> – erfüllt die Wechselregeln für: {{ d.header.careerReady.join(', ') }}. Wechsel unter Verwaltung → Laufbahn.
      </p>
      <!-- Reiter -->
      <EuNotice
        v-if="d.header.heldHours"
        variant="warn"
        data-testid="dossier-held"
      >
        <strong>{{ fmtHours(d.header.heldHours) }} Einsatzzeit zurückgehalten</strong> – Feedback ausstehend: {{ d.header.heldText }}.
        <template v-if="d.access.self">
          Gib dein Feedback beim Einsatz ab, dann wird die Zeit gutgeschrieben.
        </template>
      </EuNotice>
      <EuTabs
        v-model="tab"
        :items="tabs"
        label="Dossier-Bereiche"
        testid-prefix="tab-"
      />

      <!-- Übersicht (DO-04) -->
      <div
        v-if="tab === 'ov'"
        class="flex flex-wrap gap-5 items-start"
      >
        <div
          class="flex gap-5 flex-[2_1_460px] min-w-0 flex-col"
        >
          <section
            v-if="d.sanctions?.selfActive"
            aria-label="Laufende Sanktionen"
            class="rounded-md border border-danger-line bg-surface-200"
            data-testid="self-sanctions"
          >
            <EuCardHead>
              <EuLabel class="text-danger-text">
                LAUFENDE SANKTIONEN
              </EuLabel>
            </EuCardHead>
            <ul class="m-0 list-none py-1.5 px-0">
              <li
                v-for="(a, i) in d.sanctions.active"
                :key="i"
                class="flex flex-wrap items-baseline gap-x-3 gap-y-1 px-5 py-1.5 text-[13px]"
              >
                <EuChip
                  size="s"
                  variant="danger"
                >
                  {{ a.until }}
                </EuChip><span>{{ a.text }}</span>
              </li>
            </ul>
          </section>
          <EuCard>
            <EuCardHead>
              <EuLabel>AKTIVITÄT · EINSÄTZE PRO MONAT</EuLabel>
              <span class="font-mono text-ink-muted text-[11px]">{{ d.totals.lastYear }} in 12 Monaten</span>
            </EuCardHead>
            <div
              class="gap-2 p-5 grid grid-cols-12 items-end h-37.5 box-border"
            >
              <div
                v-for="mo in months"
                :key="mo.key"
                class="flex flex-col items-center gap-1.5 h-full justify-end"

                :title="mo.title"
              >
                <span class="font-mono text-ink-muted text-[10px]">{{ mo.count }}</span>
                <div
                  class="w-full max-w-7 rounded-t-xs bg-accent"
                  :style="{ height: `${mo.h}px` }"
                />
                <span class="font-mono text-ink-dim text-[10px]">{{ mo.label }}</span>
              </div>
            </div>
          </EuCard>
          <EuCard>
            <EuCardHead>
              <EuLabel>LETZTE EINSÄTZE</EuLabel>
            </EuCardHead>
            <ul class="list-none m-0 p-0">
              <li
                v-for="o in d.overview.recentOps"
                :key="o.id"
                class="border-b border-line text-[14px] items-center gap-3 grid grid-cols-[96px_minmax(0,1fr)_auto] py-2.5 px-5"
              >
                <span class="font-mono text-ink-muted text-[12px]">{{ fmtDay(o.date) }}</span>
                <span class="min-w-0 overflow-hidden text-ellipsis whitespace-nowrap">{{ o.title }}</span>
                <span
                  class="text-ink-muted whitespace-nowrap"
                >{{ o.role ?? '' }}</span>
              </li>
            </ul>
            <p
              v-if="!d.overview.recentOps.length"
              class="text-ink-dim m-0 py-4 px-5"
            >
              Noch keine Einsätze erfasst.
            </p>
          </EuCard>
        </div>

        <div
          class="flex gap-5 flex-[1_1_300px] min-w-0 flex-col"
        >
          <DossierPromotionCard :promotion="d.promotion" />

          <EuCard
            v-if="d.access.see.leave"
            aria-label="Urlaub"
            data-testid="leave"
          >
            <EuCardHead>
              <EuLabel>URLAUB</EuLabel>
            </EuCardHead>
            <div
              class="flex flex-col gap-3 px-5 pt-3.5 pb-4.5"
            >
              <div
                v-for="l in d.overview.leaves"
                :key="l.id"
                class="flex flex-col gap-2"
              >
                <div class="text-[14px] flex items-center gap-2.5 justify-between">
                  <span><span class="font-mono text-[13px]">{{ leaveRange(l) }}</span><br><span class="text-ink-muted text-[12px]">{{ l.reason }}</span></span>
                  <span class="flex items-center gap-2">
                    <EuButton
                      v-if="d.access.self && l.status === 'pending'"
                      size="s"

                      :disabled="busy === `leave-${l.id}`"
                      @click="act(`leave-${l.id}`, () => $fetch(`/api/leave/${l.id}`, { method: 'DELETE' }), 'Antrag zurückgezogen.')"
                    >Zurückziehen</EuButton>
                    <EuButton
                      v-else-if="leaveEndable(l) && endingLeave !== l.id"
                      size="s"
                      :data-testid="`leave-end-${l.id}`"
                      @click="startEndLeave(l.id)"
                    >{{ leaveStarted(l) ? 'Vorzeitig beenden' : 'Zurücknehmen' }}</EuButton>
                    <EuChip
                      size="s"
                      :variant="leaveStatus(l).variant"
                    >{{ leaveStatus(l).label }}</EuChip>
                  </span>
                </div>
                <div
                  v-if="endingLeave === l.id"
                  class="flex flex-wrap items-end gap-2.5 rounded-sm border border-line px-3 py-2.5"
                  :data-testid="`leave-end-form-${l.id}`"
                >
                  <EuField
                    v-if="leaveStarted(l)"
                    class="flex-[1_1_150px]"
                  >
                    Wieder da ab<EuInput
                      v-model="leaveReturnOn"
                      type="date"
                      name="returnOn"
                      :min="leaveToday"
                      :max="l.toOn ?? undefined"
                    />
                  </EuField>
                  <p
                    v-else
                    class="text-[13px] text-ink-muted m-0 flex-[1_1_150px]"
                  >
                    Der Urlaub hat noch nicht begonnen und wird ganz zurückgenommen.
                  </p>
                  <span class="flex gap-2">
                    <EuButton
                      size="s"
                      variant="primary"
                      :disabled="busy === `leave-${l.id}` || !leaveReturnOn"
                      @click="endLeave(l)"
                    >{{ leaveStarted(l) ? 'Beenden' : 'Zurücknehmen' }}</EuButton>
                    <EuButton
                      size="s"
                      variant="ghost"
                      @click="endingLeave = null"
                    >Abbrechen</EuButton>
                  </span>
                </div>
              </div>
              <p
                v-if="!d.overview.leaves.length"
                class="text-ink-dim text-[13px] m-0"
              >
                Kein Urlaub eingetragen.
              </p>
              <form
                v-if="d.access.self"
                class="flex flex-col gap-3"
                @submit.prevent="requestLeave"
              >
                <div
                  class="gap-2.5 grid grid-cols-[1fr_1fr] pt-2.5 border-t border-t-line"
                >
                  <EuField>
                    Von<EuInput
                      v-model="leaveForm.fromOn"
                      type="date"
                      name="fromOn"
                    />
                  </EuField>
                  <EuField>
                    Bis<EuInput
                      v-model="leaveForm.toOn"
                      type="date"
                      name="toOn"
                    />
                  </EuField>
                  <EuField
                    class="col-span-full"
                  >
                    Anmerkung (optional)<EuInput
                      v-model="leaveForm.reason"
                      type="text"
                      name="reason"
                      maxlength="255"
                      placeholder="z. B. Prüfungsphase"
                    />
                  </EuField>
                </div>
                <p
                  v-if="leaveError"
                  role="alert"
                  class="text-warn-text text-[13px] m-0"
                >
                  {{ leaveError }}
                </p>
                <p
                  v-if="leaveOk"
                  role="status"
                  class="text-ok-text text-[13px] m-0"
                >
                  {{ leaveOk }}
                </p>
                <div>
                  <EuButton
                    variant="primary"
                    type="submit"
                    :disabled="busy === 'leave'"
                  >
                    Urlaub beantragen
                  </EuButton>
                </div>
              </form>
            </div>
          </EuCard>

          <EuCard>
            <EuCardHead>
              <EuLabel>SLOTFREIGABEN</EuLabel><EuButton
                variant="ghost"

                @click="tab = 'qual'"
              >
                Alle anzeigen
              </EuButton>
            </EuCardHead>
            <ul
              class="flex flex-col m-0 gap-2.5 list-none px-5 pt-2.5 pb-3.5"
            >
              <li
                v-for="g in ulGroups"
                :key="g.level"
                class="flex flex-col gap-1"
              >
                <span
                  class="flex gap-2 justify-between"
                ><EuChip
                  size="s"
                  :variant="g.variant"
                >{{ g.title }}</EuChip><span class="font-mono text-ink-muted text-[12px]">{{ g.count }}</span></span>
                <span class="text-ink-soft text-[13px]">{{ g.roles.map(r => r.name + (r.rule ? ' (Regel)' : '')).join(', ') }}</span>
              </li>
              <li
                v-if="!ulGroups.length"
                class="text-ink-dim text-[13px]"
              >
                Keine Freigaben eingetragen.
              </li>
            </ul>
          </EuCard>
        </div>
      </div>

      <!-- Einsätze -->
      <EuCard
        v-else-if="tab === 'ops'"
        class="overflow-x-auto"
      >
        <table
          class="text-[14px] w-full border-collapse min-w-[720px]"
        >
          <thead>
            <tr
              class="font-mono text-ink-dim text-[11px] text-left tracking-[0.08em]"
            >
              <th
                scope="col"
                class="font-medium py-3 px-5"
              >
                DATUM
              </th>
              <th
                scope="col"
                class="font-medium p-3"
              >
                EINSATZ
              </th>
              <th
                scope="col"
                class="font-medium p-3"
              >
                KARTE
              </th>
              <th
                scope="col"
                class="font-medium p-3"
              >
                ROLLE
              </th>
              <th
                scope="col"
                class="font-medium p-3"
              >
                BEREICH
              </th>
              <th
                scope="col"
                class="font-medium p-3 text-right"
              >
                STUNDEN
              </th>
              <th
                scope="col"
                class="font-medium pr-5 pl-3 py-3"
              >
                <span class="sr-only">AAR</span>
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="o in d.ops"
              :key="o.id"
              class="border-t border-t-line"
            >
              <td
                class="font-mono text-ink-muted text-[12px] py-2.25 px-5 whitespace-nowrap"
              >
                {{ fmtDay(o.date) }}
              </td>
              <td class="py-2.25 px-3">
                {{ o.title }}
              </td>
              <td
                class="text-ink-muted py-2.25 px-3"
              >
                {{ o.mapName ?? '—' }}
              </td>
              <td class="py-2.25 px-3">
                {{ o.role ?? '—' }}
              </td>
              <td
                class="text-ink-muted py-2.25 px-3"
              >
                {{ o.area ?? '—' }}
              </td>
              <td class="py-2.25 px-3 text-right font-mono text-[13px]">
                {{ o.type === 'training' ? '—' : fmtHours(o.hours ?? 0) }}
              </td>
              <td class="pr-5 pl-3 py-2.25 text-right">
                <NuxtLink
                  :to="`/portal/einsaetze/${o.id}`"
                  class="text-[12px] font-semibold text-ink no-underline hover:underline"
                >AAR <EuGlyph name="arrow-right" /></NuxtLink>
              </td>
            </tr>
          </tbody>
        </table>
        <p
          v-if="!d.ops.length"
          class="text-ink-dim m-0 py-4 px-5"
        >
          Noch keine Einsätze erfasst.
        </p>
      </EuCard>

      <!-- Feedback: Bewertungen aus Feedbackbögen (AAR Schritt 6) und Feedback von Mitgliedern -->
      <div
        v-else-if="tab === 'fb'"
        class="flex flex-col gap-4"
      >
        <DossierCandidateStatus
          v-if="d.candidateStatus"
          :c="d.candidateStatus"
          :self="d.access.self"
        />
        <DossierAarTracking
          v-if="d.aarTracking"
          :views="d.aarTracking"
          :self="d.access.self"
        />
        <EuCard
          aria-label="Feedback von Mitgliedern"
        >
          <div
            class="border-b border-line flex flex-wrap items-center gap-2 py-3 px-5 justify-between"
          >
            <EuLabel class="text-ink-muted">
              FEEDBACK VON MITGLIEDERN
            </EuLabel>
            <EuButton
              v-if="!d.access.self && !fbGive"
              size="s"
              data-testid="dossier-fb-give"
              @click="fbGive = true"
            >
              Feedback geben
            </EuButton>
          </div>
          <div
            v-if="fbGive"
            class="p-4"
          >
            <PersonFeedbackForm
              :member-id="d.header.id"
              :name="d.header.callsign"
              @done="fbGive = false; refresh()"
              @cancel="fbGive = false"
            />
          </div>
          <div
            v-if="d.personFeedback?.length"
            class="overflow-x-auto"
          >
            <table class="w-full min-w-[720px] border-collapse text-[14px]">
              <thead>
                <tr class="text-left font-mono text-[11px] tracking-[0.08em] text-ink-dim">
                  <th
                    v-for="h in ['DATUM', 'ART', 'FEEDBACK', 'VON', 'EVENT', ...(d.feedbackDelete ? [''] : [])]"
                    :key="h"
                    scope="col"
                    class="px-3 py-3 font-medium first:pl-5"
                  >
                    {{ h }}
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="f in d.personFeedback"
                  :key="f.id"
                  class="border-t border-line align-top"
                  data-testid="dossier-fb-row"
                >
                  <td class="whitespace-nowrap py-2.25 pl-5 pr-3 font-mono text-[12px] text-ink-muted">
                    {{ fmtWhen(f.at) }}
                  </td>
                  <td class="px-3 py-2.25">
                    <EuChip
                      size="s"
                      :variant="f.kind === 'praise' ? 'ok' : 'pending'"
                    >
                      {{ f.kind === 'praise' ? 'Lob' : 'Kritik / Hinweis' }}
                    </EuChip>
                  </td>
                  <td class="px-3 py-2.25 whitespace-pre-line">
                    {{ f.text }}
                  </td>
                  <td class="px-3 py-2.25">
                    <NuxtLink
                      v-if="f.fromId"
                      :to="`/portal/mitglieder/${f.fromId}`"
                      class="text-ink no-underline hover:underline"
                    >{{ f.from }}</NuxtLink>
                    <span
                      v-else-if="f.anonymous"
                      class="text-ink-muted"
                      data-testid="dossier-fb-anonymous"
                    >Anonym</span>
                    <span v-else>Ehemaliges Mitglied</span>
                    <EuChip
                      v-if="f.anonymous && f.fromId"
                      size="s"
                      class="ml-1.5"
                      title="Die Person sieht den Absender nicht"
                    >
                      Anonym
                    </EuChip>
                  </td>
                  <td class="px-3 py-2.25">
                    <NuxtLink
                      v-if="f.operationId"
                      :to="`/portal/einsaetze/${f.operationId}`"
                      class="text-[13px] text-ink no-underline hover:underline"
                    >{{ f.title }} <EuGlyph name="arrow-right" /></NuxtLink>
                    <span v-else>{{ f.title || '—' }}</span>
                  </td>
                  <td
                    v-if="d.feedbackDelete"
                    class="whitespace-nowrap px-3 py-2.25 text-right"
                  >
                    <EuButton
                      v-if="fbDel !== f.id"
                      variant="danger"
                      size="s"
                      data-testid="dossier-fb-delete"
                      @click="fbDel = f.id"
                    >
                      Löschen
                    </EuButton>
                    <span
                      v-else
                      class="inline-flex gap-1.5"
                    >
                      <EuButton
                        size="s"
                        @click="fbDel = null"
                      >Abbrechen</EuButton>
                      <EuButton
                        variant="danger"
                        size="s"
                        :disabled="fbBusy"
                        data-testid="dossier-fb-delete-confirm"
                        @click="deletePfb(f.id)"
                      >Endgültig löschen</EuButton>
                    </span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <p
            v-else-if="d.personFeedback"
            class="text-ink-dim m-0 py-4 px-5"
          >
            Noch kein Feedback.
          </p>
          <p
            v-else
            class="text-ink-dim m-0 py-4 px-5"
          >
            Feedback zu Mitgliedern sehen nur die Person selbst und Berechtigte. Du kannst trotzdem welches geben.
          </p>
        </EuCard>
      </div>

      <!-- Dienstakte (DO-07, DO-11 bis DO-14, DO-25, DO-26) -->
      <div
        v-else-if="tab === 'akte' && d.records"
        class="flex flex-col gap-4"
      >
        <DossierMatrixBox
          v-if="d.matrix"
          :member-id="memberId"
          :box="d.matrix"
          :discharged="!!d.header.dischargedOn"
          @changed="refresh"
        />
        <DossierSanctionBox
          v-if="d.sanctions"
          :member-id="memberId"
          :box="d.sanctions"
          @changed="refresh"
        />
        <DossierRecords
          :member-id="memberId"
          :records="d.records"
          :self="d.access.ownLocked"
          :admin="d.access.admin"
          @changed="refresh"
        />
      </div>

      <!-- Qualifikationen & Slots -->
      <div
        v-else-if="tab === 'qual'"
        class="flex flex-col gap-5"
      >
        <EuCard
          aria-label="Überblick"
          class="gap-3 py-4 px-5 grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))]"
        >
          <div
            v-for="q in [{ l: 'Einsatzzeit', v: `${fmt1(d.hours.totals.operation)} h` }, { l: 'Ausbildungszeit', v: `${fmt1(d.hours.totals.training)} h` }, { l: 'Einsätze', v: String(d.hours.totals.operations) }, { l: 'Besuchte Ausbildungen', v: String(d.hours.totals.trainings) }]"
            :key="q.l"
            class="min-w-30"
          >
            <EuLabel as="div">
              {{ q.l }}
            </EuLabel>
            <div class="font-display font-bold text-[26px]">
              {{ q.v }}
            </div>
          </div>
        </EuCard>
        <EuCard
          aria-label="Slotfreigaben"
          class="mb-0"
        >
          <EuCardHead>
            <EuLabel class="text-ink-muted">
              SLOTFREIGABEN
            </EuLabel><span class="flex flex-wrap items-center gap-3"><span class="text-ink-muted text-[12px]">{{ ulNone }} Rollen ohne Freigabe (nur durch den Zeus slotbar)</span><EuButton
              size="s"
              :aria-pressed="ulDetail"
              data-testid="unlock-detail-toggle"
              @click="ulDetail = !ulDetail"
            >{{ ulDetail ? 'Übersicht' : 'Details je Bereich' }}</EuButton></span>
          </EuCardHead>
          <div
            v-if="ulDetail"
            id="unlock-detail"
            class="px-5 pt-3.5 pb-4.5"
          >
            <DossierUnlockDetail :areas="d.areas" />
          </div>
          <div
            v-else
            class="flex flex-col px-5 pt-3.5 pb-4.5 gap-3.5"
          >
            <div
              v-for="g in ulGroups"
              :key="g.level"
              class="gap-3 grid grid-cols-[170px_minmax(0,1fr)] items-start"
            >
              <span
                class="flex flex-col gap-0.5"
              ><EuChip
                size="s"
                class="self-start"
                :variant="g.variant"
              >{{ g.title }}</EuChip><span class="text-ink-muted text-[12px]">{{ g.count }} Rollen</span></span>
              <span class="flex flex-wrap gap-1.5"><span
                v-for="r in g.roles"
                :key="r.id"
                :title="r.rule ?? r.hint"
                class="text-[13px] py-0.75 px-2.25 rounded-sm border border-line-strong bg-bg"
              >{{ r.name }}<span
                v-if="r.rule"
                class="font-mono text-rule-text text-[10px] ml-1.5"
              >REGEL</span></span></span>
            </div>
            <p
              v-if="!ulGroups.length"
              class="text-ink-dim text-[13px] m-0"
            >
              Keine Freigaben eingetragen.
            </p>
          </div>
        </EuCard>
        <EuCard data-testid="hours-by-area">
          <EuCardHead>
            <EuLabel>STUNDENNACHWEIS JE BEREICH</EuLabel>
            <span class="text-ink-muted text-[12px]">Bereich aufklappen → Rollen → Missionen</span>
          </EuCardHead>
          <div class="px-5 pt-2 pb-4">
            <div class="grid grid-cols-[minmax(0,1fr)_80px_110px_110px_20px] gap-2 border-b border-line py-2 font-mono text-[11px] text-ink-dim">
              <span>BEREICH</span><span class="text-right">MISSIONEN</span><span class="text-right">EINSATZZEIT</span><span class="text-right">AUSBILDUNG</span><span />
            </div>
            <div
              v-for="a in d.hours.areas"
              :key="a.id"
              class="border-b border-line last:border-b-0"
            >
              <button
                type="button"
                class="grid w-full cursor-pointer grid-cols-[minmax(0,1fr)_80px_110px_110px_20px] items-center gap-2 border-0 bg-transparent py-2.5 text-left text-[14px] text-ink"
                :aria-expanded="openArea === a.id"
                :data-testid="`area-${a.code}`"
                @click="openArea = openArea === a.id ? null : a.id; openRole = null"
              >
                <span class="flex items-center gap-2.5"><span
                  class="size-2.5 shrink-0 rounded-full"
                  :style="{ background: a.color }"
                />{{ a.name }} <span class="font-mono text-[11px] text-ink-dim">{{ a.code }}</span></span>
                <span class="text-right font-mono text-[13px]">{{ a.missions }}</span>
                <span
                  class="text-right font-mono text-[12px]"
                  :data-testid="`area-${a.code}-op`"
                >{{ fmtHours(a.operation) }}<span
                  v-if="a.held"
                  class="text-gold-text"
                  title="zurückgehalten, bis das Feedback abgegeben ist"
                > +{{ fmtHours(a.held) }}</span></span>
                <span class="text-right font-mono text-[12px] text-ink-muted">{{ fmtHours(a.training) }}</span>
                <EuGlyph
                  class="text-ink-muted"
                  :name="openArea === a.id ? 'chevron-down' : 'chevron-right'"
                />
              </button>
              <div
                v-if="openArea === a.id"
                class="grid gap-5 pb-4 pl-5 md:grid-cols-2"
              >
                <div>
                  <EuLabel
                    as="div"
                    class="mb-1.5"
                  >
                    ROLLEN · EINSATZZEIT
                  </EuLabel>
                  <div
                    v-for="r in a.roles"
                    :key="r.role"
                  >
                    <button
                      type="button"
                      class="flex w-full cursor-pointer items-center gap-2 border-0 bg-transparent py-1 text-left text-[13px] text-ink"
                      @click="openRole = openRole === r.role ? null : r.role"
                    >
                      <EuGlyph
                        class="text-ink-muted"
                        :name="openRole === r.role ? 'chevron-down' : 'chevron-right'"
                      /><span class="flex-1">{{ r.role }}</span><span class="text-ink-soft">{{ r.count }}×</span><span class="font-mono text-[12px]">{{ fmtHours(r.hours) }}</span>
                    </button>
                    <ul
                      v-if="openRole === r.role"
                      class="m-0 flex list-none flex-col gap-0.5 py-1 pl-5"
                    >
                      <li
                        v-for="m in r.missions"
                        :key="m.operationId"
                        class="flex items-center gap-2 text-[13px]"
                      >
                        <span class="font-mono text-[11px] text-ink-muted">{{ fmtDay(m.date) }}</span>
                        <NuxtLink
                          :to="`/portal/einsaetze/${m.operationId}`"
                          class="flex-1 text-ink no-underline hover:underline"
                          title="Besetzung öffnen"
                        >{{ m.title }}</NuxtLink>
                        <span
                          class="font-mono text-[12px]"
                          :class="m.held ? 'text-gold-text' : ''"
                          :title="m.held ? 'zurückgehalten, bis das Feedback abgegeben ist' : undefined"
                        >{{ fmtHours(m.hours) }}</span>
                      </li>
                    </ul>
                  </div>
                  <p
                    v-if="!a.roles.length"
                    class="m-0 text-[13px] text-ink-dim"
                  >
                    Keine erfassten Einsätze in diesem Bereich.
                  </p>
                  <p
                    v-if="a.legacy"
                    class="m-0 mt-1.5 text-[12px] text-ink-muted"
                  >
                    Davon aus dem Altbestand (Sheets): {{ fmtHours(a.legacy) }} vor der Weitergabe.
                  </p>
                </div>
                <div>
                  <EuLabel
                    as="div"
                    class="mb-1.5"
                  >
                    AUSBILDUNGSZEIT
                  </EuLabel>
                  <div
                    v-for="t in a.trainings"
                    :key="t.id"
                    class="flex items-center gap-2 py-1 text-[13px]"
                  >
                    <span class="flex flex-1 flex-col">
                      <span class="flex flex-wrap items-center gap-1.5">
                        <EuChip size="s">{{ TRAIN_KIND[t.kind] ?? t.kind }}</EuChip>
                        <NuxtLink
                          v-if="t.operationId"
                          :to="`/portal/einsaetze/${t.operationId}`"
                          class="text-ink no-underline hover:underline"
                        >{{ t.title }}</NuxtLink>
                        <span v-else>{{ t.title }}</span>
                      </span>
                      <span
                        v-if="t.by"
                        class="text-[12px] text-ink-dim"
                      >durch {{ t.by }}</span>
                    </span>
                    <span class="font-mono text-[12px]">{{ fmtHours(t.hours) }}</span>
                  </div>
                  <p
                    v-if="!a.trainings.length"
                    class="m-0 text-[13px] text-ink-dim"
                  >
                    Keine Ausbildungszeit in diesem Bereich.
                  </p>
                </div>
              </div>
            </div>
            <p class="m-0 mt-3 text-[12px] text-ink-muted">
              Einsatzzeit je Bereich inklusive Weitergabe (z. B. Führung → Kern-Infanterie). Ausbildungszeit zählt nicht für Beförderungen.
            </p>
          </div>
        </EuCard>
        <EuCard>
          <EuCardHead>
            <EuLabel>BESUCHTE AUSBILDUNGEN</EuLabel>
          </EuCardHead>
          <ul class="m-0 flex list-none flex-col p-0 px-5 pb-3">
            <li
              v-for="(t, i) in d.hours.visited"
              :key="i"
              class="border-b border-line py-2 text-[14px] last:border-b-0"
            >
              {{ t.title }}<br><span class="text-[12px] text-ink-muted">{{ t.area }}{{ t.by ? ` · Ausbilder ${t.by}` : '' }}</span>
            </li>
          </ul>
          <p
            v-if="!d.hours.visited.length"
            class="m-0 px-5 pb-4 text-[14px] text-ink-dim"
          >
            Keine Ausbildungen erfasst.
          </p>
        </EuCard>
      </div>

      <!-- Interne Notizen (DO-09) -->
      <EuCard
        v-else-if="tab === 'notes' && d.notes"
        class="max-w-[900px] border-[#5C4A1E]"
        aria-label="Interne Notizen"

        data-testid="notes"
      >
        <EuCardHead>
          <EuLabel
            class="text-[#E8C468]"
          >
            INTERNE NOTIZEN
          </EuLabel>
          <span class="flex flex-wrap items-center gap-3">
            <span class="text-ink-muted text-[12px]">nur mit Berechtigung sichtbar</span>
            <EuButton
              v-if="d.techcheck && !techOpen"
              size="s"
              data-testid="techcheck-open"
              @click="techOpen = true"
            >
              Techcheck erfassen
            </EuButton>
          </span>
        </EuCardHead>
        <DossierTechcheckForm
          v-if="techOpen && d.techcheck"
          :member-id="memberId"
          :name="d.header.callsign"
          :setup="d.techcheck"
          @saved="refresh()"
          @close="techOpen = false"
        />
        <ul
          class="m-0 list-none py-1.5 px-0"
        >
          <li
            v-for="n in d.notes"
            :key="n.id"
            class="border-b border-line text-[14px] flex gap-2 py-2.5 px-5 justify-between items-start"
          >
            <span><span class="whitespace-pre-line">{{ n.text }}</span><br><span class="font-mono text-ink-muted text-[11px]">{{ fmtDay(String(n.at)) }} · {{ n.by ?? '—' }}</span></span>
            <EuButton
              variant="danger"
              size="icon"
              class="border-0"
              :aria-label="`Notiz vom ${fmtDay(String(n.at))} löschen`"
              title="Löschen"
              :disabled="busy === `note-${n.id}`"
              @click="deleteNote(n.id)"
            >
              ×
            </EuButton>
          </li>
        </ul>
        <p
          v-if="!d.notes.length"
          class="text-ink-dim text-[13px] m-0 px-5 pt-1 pb-2.5"
        >
          Keine Notizen.
        </p>
        <div
          class="flex flex-col gap-2 px-5 pt-2.5 pb-4"
        >
          <EuInput
            v-model="noteText"
            as="textarea"
            rows="2"
            aria-label="Neue Notiz"
            maxlength="5000"
            placeholder="Notiz hinzufügen …"
            class="[font-family:inherit] resize-y"
          />
          <div>
            <EuButton
              size="s"
              :disabled="busy === 'note' || !noteText.trim()"
              @click="addNote"
            >
              Notiz speichern
            </EuButton>
          </div>
        </div>
      </EuCard>

      <!-- Ausbildungen: Meilensteine und Freigaben aus dem Ausbildungscenter -->
      <DossierTrainingTab
        v-else-if="tab === 'ausb'"
        :member-id="memberId"
        @changed="refresh"
      />

      <!-- Anwesenheit für Gesprächstermine mit Anwärtern (nur eigenes Profil) -->
      <DossierInterviewTab
        v-else-if="tab === 'anw' && d.access.self"
      />

      <!-- Verwaltung (DO-10) -->
      <div
        v-else-if="tab === 'adm' && d.access.admin"
        class="flex flex-col gap-4"
        data-testid="admin"
      >
        <DossierRankForm
          v-if="d.rankAdmin && !d.access.ownLocked"
          :member-id="memberId"
          :admin="d.rankAdmin"
          :next-rank-id="d.promotion?.nextRankId ?? null"
          @changed="refresh"
        />
        <EuCard
          v-if="d.access.can.hours"
          data-testid="admin-hours"
        >
          <EuCardHead>
            <EuLabel>ZEITEN · BESONDERE GUTSCHRIFT / ABZUG</EuLabel>
          </EuCardHead>
          <div class="grid gap-6 p-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <div class="flex flex-col gap-3">
              <div class="flex flex-wrap gap-x-3 gap-y-1 text-[12px] text-ink-muted">
                <span
                  v-for="a in d.hours.areas"
                  :key="a.id"
                ><span class="font-mono text-ink-soft">{{ a.code }}</span> {{ fmtHours(a.operation) }}</span>
              </div>
              <div class="flex flex-wrap items-end gap-2.5">
                <EuField label="Zeitart">
                  <EuInput
                    v-model="hForm.kind"
                    as="select"
                  >
                    <option value="operation">
                      Einsatzzeit
                    </option>
                    <option value="training">
                      Ausbildungszeit
                    </option>
                  </EuInput>
                </EuField>
                <EuField label="Bereich">
                  <EuInput
                    v-model="hForm.areaId"
                    as="select"
                    data-testid="hours-area"
                  >
                    <option value="">
                      Bereich …
                    </option>
                    <option
                      v-for="a in d.hours.areas"
                      :key="a.id"
                      :value="a.id"
                    >
                      {{ a.name }}
                    </option>
                  </EuInput>
                </EuField>
                <EuField label="Stunden (±)">
                  <EuInput
                    v-model="hForm.hours"
                    class="w-24"
                    placeholder="+4 / -2,5"
                    data-testid="hours-value"
                  />
                </EuField>
              </div>
              <EuField label="Grund (Pflicht)">
                <EuInput
                  v-model="hForm.reason"
                  placeholder="z. B. Zeus-Unterstützung beim Manöver nicht erfasst"
                  data-testid="hours-reason"
                />
              </EuField>
              <div>
                <EuButton
                  variant="primary"
                  :disabled="busy === 'hours'"
                  data-testid="hours-book"
                  @click="bookHours"
                >
                  Buchen
                </EuButton>
              </div>
              <ul
                v-if="d.hours.specials.length"
                class="m-0 flex list-none flex-col gap-1 p-0"
              >
                <li
                  v-for="x in d.hours.specials"
                  :key="x.id"
                  class="flex flex-wrap gap-x-2 text-[13px]"
                >
                  <span class="font-mono text-[11px] text-ink-muted">{{ fmtWhen(x.at) }}</span>
                  <span :class="x.hours < 0 ? 'text-danger-text' : 'text-ok-text'">{{ x.hours > 0 ? '+' : '' }}{{ fmtHours(x.hours) }}</span>
                  <span>{{ x.kind === 'operation' ? 'Einsatzzeit' : 'Ausbildungszeit' }} · {{ x.area }}</span>
                  <span class="text-ink-muted">{{ x.reason }}{{ x.by ? ` · durch ${x.by}` : '' }}</span>
                </li>
              </ul>
            </div>
            <div class="flex flex-col gap-2.5">
              <span class="text-[14px] font-semibold">Stichtag letzte Beförderung <span class="text-ink-muted">· aktuell {{ fmtDay(d.header.lastPromotionOn) }}</span></span>
              <div class="flex flex-wrap items-end gap-2.5">
                <EuField label="Neues Datum">
                  <EuInput
                    v-model="lpDate"
                    type="date"
                    data-testid="lp-date"
                  />
                </EuField>
                <EuButton
                  :disabled="!lpDate || busy === 'lp'"
                  data-testid="lp-set"
                  @click="setLp"
                >
                  Stichtag setzen
                </EuButton>
              </div>
              <p class="m-0 text-[12px] text-ink-muted">
                Ab diesem Tag zählen „+{{ d.promotionLabels.ki.code }} seit letzter Beförderung“ und die Mindesttage.
              </p>
            </div>
          </div>
        </EuCard>
        <div
          class="flex flex-wrap gap-4 items-start"
        >
          <EuCard
            v-if="d.access.can.discord && d.discord"
            class="flex-[1_1_380px] min-w-0"

            data-testid="admin-discord"
          >
            <div
              class="border-b border-line py-3 px-4.5"
            >
              <EuLabel class="text-ink-muted">
                DISCORD-KONTO
              </EuLabel>
            </div>
            <div
              class="flex flex-col py-4 px-4.5 gap-3.5"
            >
              <template v-if="d.discord.linked">
                <div
                  class="flex items-center gap-3 py-3 px-3.5 border border-line-strong rounded-md bg-bg"
                >
                  <span
                    aria-hidden="true"
                    class="flex items-center w-10 h-10 flex-none rounded-md bg-discord justify-center"
                  ><img
                    class="block w-6 h-4.5"
                    src="/img/discord/discord-symbol-white.svg"
                    alt=""
                    width="24"
                    height="18"
                  ></span>
                  <span
                    class="flex flex-col min-w-0"
                  ><span
                    class="font-semibold wrap-anywhere"
                  >{{ d.discord.displayName || '—' }}</span><span
                    class="font-mono text-ink-muted text-[12px] wrap-anywhere"
                  >ID {{ d.discord.externalId }}</span><span class="text-ink-muted text-[12px]">{{ d.discord.confirmed ? 'bestätigt' : 'Bestätigung bei der nächsten Anmeldung' }}{{ d.discord.linkedAt ? ` · verbunden ${fmtDay(String(d.discord.linkedAt))}` : '' }}</span></span>
                </div>
                <div v-if="!askUnlink">
                  <EuButton
                    size="s"
                    variant="danger"

                    @click="askUnlink = true"
                  >
                    Verbindung lösen
                  </EuButton>
                </div>
                <div
                  v-else
                  role="alert"
                  class="flex flex-col gap-2.5 py-3 px-3.5 border border-danger-text rounded-md bg-[rgba(242,160,160,0.10)]"
                >
                  <span class="text-ink text-[13px]">Verbindung wirklich lösen? {{ d.header.callsign }} kann sich danach erst wieder anmelden, wenn ein Konto zugeordnet ist.</span>
                  <span class="flex gap-2"><EuButton
                    size="s"
                    variant="danger"

                    :disabled="busy === 'discord'"
                    @click="unlinkDiscord"
                  >Ja, lösen</EuButton><EuButton
                    size="s"

                    @click="askUnlink = false"
                  >Abbrechen</EuButton></span>
                </div>
              </template>
              <p
                v-else
                class="text-ink-muted text-[13px] m-0 py-3 px-3.5 border border-dashed border-line-strong rounded-md"
              >
                Mit dieser Akte ist kein Discord-Konto verbunden. {{ d.header.callsign }} kann sich erst anmelden, wenn eins zugeordnet ist.
              </p>
              <form
                class="flex flex-col gap-2.5 pt-3 border-t border-t-line"

                @submit.prevent="linkDiscord"
              >
                <span class="text-[13px] font-semibold">{{ d.discord.linked ? 'Anderes Konto zuordnen' : 'Konto zuordnen' }}</span>
                <div
                  class="flex flex-wrap gap-2.5 items-end"
                >
                  <label
                    class="text-ink-muted text-[13px] flex gap-1.5 flex-col flex-[1_1_200px]"
                  >Discord-ID *<EuInput
                    v-model="discordId"
                    type="text"
                    inputmode="numeric"
                    name="discordId"
                    placeholder="17–20 Ziffern"
                    class="font-mono"
                  /></label>
                </div>
                <p class="text-ink-muted text-[12px] m-0">
                  Die Person bestätigt die Zuordnung bei ihrer nächsten Anmeldung.
                </p>
                <div>
                  <EuButton
                    variant="primary"
                    type="submit"
                    :disabled="busy === 'discord' || !discordId.trim()"
                  >
                    Zuordnen
                  </EuButton>
                </div>
              </form>
            </div>
          </EuCard>

          <EuCard
            v-if="d.access.can.career && d.admin"
            class="flex-[1_1_380px] min-w-0"

            data-testid="admin-assignment"
          >
            <div
              class="border-b border-line py-3 px-4.5"
            >
              <EuLabel class="text-ink-muted">
                LAUFBAHN &amp; DIENSTPOSTEN
              </EuLabel>
            </div>
            <div
              class="flex flex-col gap-3 py-4 px-4.5"
            >
              <div
                class="flex flex-wrap gap-2.5 items-end"
              >
                <label
                  class="text-ink-muted text-[13px] flex gap-1.5 flex-col flex-[1_1_160px]"
                >Laufbahn (eine)<EuInput
                  v-model="assign.careerId"
                  as="select"
                  name="careerId"
                  @change="confirmIssues = null"
                >
                  <option
                    v-for="c in d.admin.careers"
                    :key="c.id"
                    :value="String(c.id)"
                  >{{ c.name }}</option>
                </EuInput></label>
                <label
                  class="text-ink-muted text-[13px] flex gap-1.5 flex-col flex-[1_1_180px]"
                >Organisationseinheit<EuInput
                  v-model="assign.orgUnitId"
                  as="select"
                  name="orgUnitId"
                >
                  <option value="">Ohne Zuordnung</option>
                  <option
                    v-for="u in d.admin.orgUnits.filter(x => x.kind !== 'unassigned')"
                    :key="u.id"
                    :value="String(u.id)"
                  >{{ u.name }}</option>
                </EuInput></label>
              </div>
              <fieldset
                class="flex flex-col m-0 gap-1.5 p-0 border-0"
              >
                <legend
                  class="text-ink-muted text-[13px] px-0 pt-0 pb-1.5"
                >
                  Dienstposten (mehrere möglich)
                </legend>
                <div
                  v-for="g in d.admin.postGroups"
                  :key="g.label"
                  class="flex flex-col gap-1 pt-1"
                >
                  <EuLabel
                    as="p"
                    class="m-0 uppercase"
                  >
                    {{ g.label }}
                  </EuLabel>
                  <div class="flex flex-wrap gap-1.5">
                    <button
                      v-for="p in g.posts"
                      :key="p.id"
                      type="button"
                      :aria-pressed="assign.postIds.includes(p.id)"
                      :data-testid="`post-${p.name}`"
                      class="inline-flex min-h-9 cursor-pointer flex-col items-start justify-center gap-px rounded-md border border-line-control bg-surface-200 px-3 text-[13px] font-semibold text-ink-soft aria-pressed:border-accent aria-pressed:bg-accent-soft aria-pressed:text-accent-text"
                      @click="togglePost(p.id)"
                    >
                      <span><EuGlyph
                        v-if="assign.postIds.includes(p.id)"
                        name="check"
                        class="mr-1"
                      />{{ p.name }}</span>
                      <span
                        v-if="assign.postIds.includes(p.id) && postIssues(p).length"
                        class="text-warn-text text-[10px] font-medium"
                      >Voraussetzung: {{ postIssues(p).join(', ') }}</span>
                    </button>
                  </div>
                </div>
                <p class="text-ink-muted text-[12px] m-0">
                  Dienstposten mit Einheit (z. B. B1 · Verwaltung) setzen das Mitglied automatisch ins Organigramm. Fehlen Voraussetzungen, kann trotzdem vergeben werden (mit Bestätigung).
                </p>
              </fieldset>
              <div
                class="flex flex-wrap gap-2.5 items-end"
              >
                <EuField>
                  Wirksam ab<EuInput
                    v-model="assign.date"
                    type="date"
                    name="date"
                  />
                </EuField>
                <label
                  class="text-ink-muted text-[13px] flex gap-1.5 flex-col flex-[1_1_200px]"
                >Bemerkung<EuInput
                  v-model="assign.note"
                  type="text"
                  name="note"
                  maxlength="2000"
                  placeholder="z. B. Berufung zum Kompaniefeldwebel"
                /></label>
              </div>
              <p class="text-ink-muted text-[12px] m-0">
                Welche Rechte Laufbahn und Dienstposten mitbringen, legen Superuser im Adminpanel fest.
              </p>
              <div
                v-if="confirmIssues"
                role="alert"
                class="flex flex-col gap-2.5 py-3 px-3.5 border border-warn rounded-md bg-[rgba(217,119,6,0.16)]"
              >
                <span class="text-ink text-[13px]">Voraussetzungen nicht erfüllt: {{ confirmIssues.join('; ') }}</span>
              </div>
              <div class="flex gap-2">
                <EuButton
                  v-if="!confirmIssues"
                  variant="primary"

                  :disabled="busy === 'assign'"

                  @click="saveAssignment(false)"
                >
                  Änderungen eintragen
                </EuButton>
                <template v-else>
                  <EuButton
                    variant="primary"

                    :disabled="busy === 'assign'"

                    @click="saveAssignment(true)"
                  >
                    Trotzdem vergeben
                  </EuButton>
                  <EuButton

                    @click="confirmIssues = null"
                  >
                    Abbrechen
                  </EuButton>
                </template>
              </div>
            </div>
          </EuCard>
        </div>

        <EuCard
          v-if="d.access.can.unlock"
          aria-label="Slotfreigaben bearbeiten"
          data-testid="admin-unlocks"
        >
          <div
            class="border-b border-line flex flex-wrap gap-2 py-3 px-4.5 justify-between"
          >
            <EuLabel class="text-ink-muted">
              SLOTFREIGABEN
            </EuLabel><span class="text-ink-muted text-[12px]">{{ ulChanged.length }} geändert</span>
          </div>
          <div
            class="flex flex-col gap-3 py-4 px-4.5"
          >
            <div
              class="text-ink-muted text-[12px] flex flex-wrap gap-y-1.5 gap-x-4"
            >
              <span><strong class="text-ink-muted">–</strong> keine</span><span><strong class="text-gold-text">2nd / 1st</strong> fest ab 2nd / 1st UP</span><span><strong class="text-ok-text">Frei</strong> freigeschaltet</span><span><strong class="text-danger-text"><EuGlyph name="x" /></strong> verboten</span><span><strong class="text-rule-text">Regel</strong> bedingt freigeschaltet (wirksame Stufe)</span><span><strong class="text-ok-text border border-dashed border-ok-text rounded-sm px-1">Frei</strong> Grundfreigabe (für alle)</span><span><strong class="text-danger-text border border-dashed border-danger-text rounded-sm px-1"><EuGlyph name="x" /></strong> für alle gesperrt – eigene Stufe = Ausnahme</span>
            </div>
            <div
              class="gap-3 grid grid-cols-[repeat(auto-fill,minmax(340px,1fr))]"
            >
              <section
                v-for="a in d.areas"
                :key="a.id"
                class="border border-line rounded-md bg-surface-100"
                :aria-label="a.name"
              >
                <div
                  class="border-b border-line flex gap-2 py-2 px-3 justify-between items-baseline"
                >
                  <span class="text-ink text-[13px] font-semibold">{{ a.name }}</span>
                </div>
                <div
                  v-for="r in a.roles"
                  :key="r.id"
                  class="flex items-center gap-2 border-t border-t-[#1B1F27] px-3 py-1.25"
                  :class="(ulDraft[r.id] ?? null) !== (r.own ?? null) ? 'bg-accent-soft' : ''"
                >
                  <span
                    :title="r.lockedAll ? `${r.name}\nFür alle gesperrt. Eine eigene Stufe (Frei, 1st, 2nd) gibt die Rolle nur für diese Person frei.` : r.rule ? `${r.name}\n${r.rule}. Eine eigene Freigabe bleibt auch, wenn die Bedingung wegfällt.` : r.base ? `${r.name}\nGrundfreigabe: für jedes Mitglied freigeschaltet. Eine eigene Stufe ersetzt sie.` : r.name"
                    class="flex-[1_1_auto] text-ink text-[13px] min-w-0 whitespace-nowrap overflow-hidden text-ellipsis"
                  >{{ r.name }}<span
                    v-if="r.lockedAll"
                    class="font-mono text-danger-text text-[10px] ml-1.5"
                  >GESPERRT</span><span
                    v-else-if="r.baseUnlock"
                    class="font-mono text-ok-text text-[10px] ml-1.5"
                  >ALLE</span></span>
                  <span
                    class="flex-none inline-flex"
                    role="group"
                    :aria-label="`Freigabe ${r.name}`"
                  ><button
                    v-for="(sg, i) in SEG"
                    :key="sg.label"
                    type="button"
                    :aria-pressed="(ulDraft[r.id] ?? null) === sg.value"
                    :aria-label="`${r.name}: ${sg.title}${isRuleSeg(r, sg) ? ' (durch Regel)' : isBaseSeg(r, sg) ? ' (Grundfreigabe)' : isLockSeg(r, sg) ? ' (für alle gesperrt)' : ''}`"
                    :title="isRuleSeg(r, sg) ? `${sg.title} durch Regel: ${r.rule}` : isBaseSeg(r, sg) ? `${sg.title} durch Grundfreigabe (für alle)` : isLockSeg(r, sg) ? `${sg.title}: Rolle für alle gesperrt` : sg.title"
                    :data-rule="isRuleSeg(r, sg) || undefined"
                    :data-base="isBaseSeg(r, sg) || undefined"
                    :data-locked="isLockSeg(r, sg) || undefined"
                    class="relative -ml-px min-h-7 min-w-9 cursor-pointer border px-1.5 font-mono text-[11px]"
                    :style="segStyle(i, sg, isOwnSeg(r, sg), isRuleSeg(r, sg), isBaseSeg(r, sg) || isLockSeg(r, sg))"
                    @click="ulDraft[r.id] = sg.value"
                  ><EuGlyph
                    v-if="sg.value === 'N'"
                    name="x"
                  /><template v-else>{{ sg.label }}</template></button></span>
                </div>
              </section>
            </div>
            <div
              class="flex flex-wrap gap-2.5 items-end"
            >
              <label
                class="text-ink-muted text-[13px] flex gap-1.5 flex-col flex-[1_1_260px]"
              >Bemerkung<EuInput
                v-model="ulNote"
                type="text"
                maxlength="500"
                placeholder="z. B. Sanitäter-Ausbildung bestanden"
              /></label>
              <EuButton
                variant="primary"

                :disabled="busy === 'unlock'"

                @click="saveUnlocks"
              >
                Freigaben speichern
              </EuButton>
            </div>
            <p class="text-ink-muted text-[12px] m-0">
              Ohne Freigabe kann sich das Mitglied nicht selbst eintragen – der Zeus kann es trotzdem einteilen.
            </p>
          </div>
        </EuCard>

        <div class="flex flex-wrap items-start gap-4">
          <DossierMatrixForm
            v-if="d.matrixOn"
            :member-id="memberId"
            @changed="refresh"
          />
          <DossierRecordForm
            v-if="d.recordForm"
            :member-id="memberId"
            :form="d.recordForm"
            :roles="allRoles"
            @changed="refresh"
          />
        </div>
        <p
          v-if="d.access.self"
          class="m-0 text-[13px] text-ink-muted"
        >
          Das ist dein eigenes Dossier: Rang, Sanktionen und Akteneinträge ändert jemand anderes.
        </p>
      </div>
    </div>
  </PortalPage>
</template>
