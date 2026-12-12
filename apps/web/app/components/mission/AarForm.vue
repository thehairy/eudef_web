<script setup lang="ts">
/*
 * After Action Report (AA-04 ff.): öffnet ab Missionsbeginn (WUN-46) für Hauptzeus, Missionsbauer und „Alle
 * Missionen verwalten“. Besetzung kommt aus der Slotliste; Anwesenheit, Nachslotten, Umsetzen, Kommen/Gehen, Fehlen,
 * Verlauf, Gutschrift und vorgemerkte Beförderungen. Der Zwischenstand wird automatisch auf dem Server gespeichert
 * (gemeinsam für alle, die den AAR schreiben) und im Browser zwischengelagert; veröffentlicht wird nach Missionsende.
 */
import {
  AAR_RESULTS, aarAbsentees, aarCredit, type AbortHours, type AbsenceStatus, type EventType, factorNeedsApproval, factorValid, FEEDBACK_ALWAYS_REQUIRED, feedbackRequiredDefault, fmtHours, partCredit,
} from '@eudef/domain'
import { apiError, fmtWhen } from '~/utils/format'
import { berlinTime } from '~/utils/mission'

const props = defineProps<{ missionId: number, dateText: string, timeText: string, startText?: string, phase?: string }>()
const emit = defineEmits<{ published: [operationId: number] }>()
const toast = useToast()
const { data: f, error, refresh: refreshForm } = await useFetch(() => `/api/missions/${props.missionId}/aar`, { key: `aar-${props.missionId}` })
/* Beginn und Ende der Mission (Live-Aktualisierung der Einsatzseite): Formular öffnet bzw. „Veröffentlichen“ wird frei */
watch(() => props.phase, (a, b) => {
  if (a !== b) void refreshForm()
})

interface Row {
  memberId: number
  /** aus der Slotliste übernommen */
  planned: boolean
  present: boolean
  slotId: number | null
  newSlot: { groupId: number, roleId: number } | null
  areaId: number | null
  from: string
  to: string
  /** nachgeslottet oder umgesetzt */
  change: '' | 'late' | 'moved'
}
interface Draft {
  result: string | null
  summary: string
  timeline: { time: string, text: string }[]
  start: string
  end: string
  factor: string
  rows: Row[]
  absences: Record<number, { status: 'unexcused' | 'excused', reason: string }>
  extra: { areaId: number, hours: number }[]
  pronounce: number[]
  /** Mission abgebrochen: Grund und Stundenregel (Vorschlag aus „Mission beenden“) */
  aborted?: boolean
  abortReason?: string
  abortHours?: string | null
  /** Feedback ist Pflicht (nur Eventarten ohne feste Pflicht); leer = Standard der Eventart */
  feedbackRequired?: boolean | null
  extraFeedback?: boolean
  /** Vorschläge des Servers beim letzten Laden (Ende, Abbruch): ändern sie sich nach Missionsende, wandern sie in unberührte Felder nach */
  basis?: Basis
}
interface Basis { start: string, end: string, aborted: boolean, reason: string, hours: string | null }
/** Zwischenlager im Browser: Stand des Servers (rev), auf dem die Eingaben aufbauen, und ob sie noch nicht gespeichert sind */
interface Local { v: 2, rev: number, dirty: boolean, data: Draft }

const d = reactive<Draft>({ result: null, summary: '', timeline: [], start: '', end: '', factor: '1', rows: [], absences: {}, extra: [], pronounce: [], aborted: false, abortReason: '', abortHours: null, extraFeedback: false })
const draftKey = computed(() => `eudef-aar-${props.missionId}`)

/* Zwischenstand (WUN-46): Server ist die Quelle, der Browser puffert ungespeicherte Eingaben */
const rev = ref(0)
const saveState = ref<'' | 'saving' | 'saved' | 'error'>('')
const savedInfo = ref<{ at: string, by: string } | null>(null)
type ServerDraft = { data: unknown, rev: number, updatedAt: string | Date, updatedBy: string }
/** Jemand anderes hat zwischendurch gespeichert: dessen Stand und die eigenen Eingaben */
const conflict = ref<{ theirs: ServerDraft, mine: Draft } | null>(null)
let lastJson = ''
let saveTimer: ReturnType<typeof setTimeout> | null = null

function readLocal(): Local | null {
  if (!import.meta.client) return null
  try {
    const raw = localStorage.getItem(draftKey.value)
    if (!raw) return null
    const x = JSON.parse(raw) as Local | Draft
    // Älteres Format (nur im Browser): als ungespeicherte Eingaben ohne Serverstand behandeln
    return 'v' in x && x.v === 2 ? x : { v: 2, rev: 0, dirty: true, data: x as Draft }
  }
  catch {
    return null
  }
}
function writeLocal(dirty: boolean) {
  if (import.meta.client) localStorage.setItem(draftKey.value, JSON.stringify({ v: 2, rev: rev.value, dirty, data: d } satisfies Local))
}
function emptyDraft(): Draft {
  return { result: null, summary: '', timeline: [], start: '', end: '', factor: '1', rows: [], absences: {}, extra: [], pronounce: [], aborted: false, abortReason: '', abortHours: null, feedbackRequired: null, extraFeedback: false }
}
function apply(data: Draft) {
  Object.assign(d, emptyDraft(), data)
  syncPlanned()
  syncBasis()
  lastJson = JSON.stringify(d)
}
function setSaved(x: ServerDraft) {
  rev.value = x.rev
  savedInfo.value = { at: berlinTime(x.updatedAt), by: x.updatedBy }
}
function initDraft() {
  const x = f.value
  if (!x) return
  const server = x.draft as ServerDraft | null
  const local = readLocal()
  if (local?.dirty && local.rev === (server?.rev ?? 0)) {
    // Ungespeicherte Eingaben auf dem aktuellen Serverstand: weiter damit, gleich speichern
    rev.value = local.rev
    if (server) setSaved(server)
    apply(local.data)
    lastJson = ''
    scheduleSave()
    return
  }
  if (server) {
    setSaved(server)
    apply(server.data as Draft)
    if (local?.dirty) conflict.value = { theirs: server, mine: local.data }
    writeLocal(false)
    return
  }
  rev.value = 0
  const fresh = emptyDraft()
  fresh.start = x.defaults.start
  fresh.end = x.defaults.end
  fresh.aborted = x.end.aborted
  fresh.abortReason = x.end.reason
  fresh.abortHours = x.end.hours
  fresh.rows = x.planned.map(p => ({ memberId: p.memberId, planned: true, present: true, slotId: p.slotId, newSlot: null, areaId: null, from: '', to: '', change: '' }))
  fresh.basis = basisNow()
  Object.assign(d, fresh)
  lastJson = JSON.stringify(d)
}
function basisNow(): Basis | undefined {
  const x = f.value
  return x ? { start: x.defaults.start, end: x.defaults.end, aborted: x.end.aborted, reason: x.end.reason, hours: x.end.hours } : undefined
}
/**
 * Vorschläge nachziehen: Wer den AAR während der Mission anfängt, kennt das echte Ende und einen Abbruch noch nicht.
 * Felder, die noch auf dem alten Vorschlag stehen, übernehmen den neuen; selbst geänderte bleiben.
 */
function syncBasis() {
  const now = basisNow()
  if (!now) return
  const b = d.basis
  if (b) {
    if (d.start === b.start) d.start = now.start
    if (d.end === b.end) d.end = now.end
    if (!!d.aborted === b.aborted) d.aborted = now.aborted
    if ((d.abortReason ?? '') === b.reason) d.abortReason = now.reason
    if ((d.abortHours ?? null) === b.hours) d.abortHours = now.hours
  }
  d.basis = now
}
/**
 * Entwurf an die aktuelle Slotliste anpassen: Wer inzwischen umgeslottet, neu eingeteilt oder ausgetragen wurde,
 * steht so im AAR wie in der Slotliste. Eigene Eingaben (Anwesenheit, Kommen/Gehen, Bereich) bleiben erhalten,
 * solange die Person noch auf demselben Slot steht (ein Umsetzen im AAR gilt dann als überholt); Nachgeslottete
 * aus dem AAR bleiben stehen.
 */
function syncPlanned() {
  const x = f.value
  if (!x) return
  const old = new Map(d.rows.filter(r => r.planned).map(r => [r.memberId, r]))
  const planned: Row[] = x.planned.map((p) => {
    const o = old.get(p.memberId)
    if (o && o.slotId === p.slotId) return o
    return { memberId: p.memberId, planned: true, present: true, slotId: p.slotId, newSlot: null, areaId: null, from: '', to: '', change: '' }
  })
  const plannedIds = new Set(planned.map(r => r.memberId))
  const taken = new Set(planned.filter(r => r.present && r.slotId != null).map(r => r.slotId!))
  // Im AAR Nachgeslottete behalten, außer sie sind jetzt regulär geslottet oder ihr Slot ist inzwischen belegt
  const late = d.rows.filter(r => !r.planned && !plannedIds.has(r.memberId) && (r.slotId == null || !taken.has(r.slotId)))
  d.rows = [...planned, ...late]
}
const editable = computed(() => !!f.value?.open && !!f.value.mayEdit)
onMounted(initDraft)
watch(f, initDraft)
watch(d, () => {
  if (!import.meta.client || !editable.value) return
  if (JSON.stringify(d) === lastJson) return
  writeLocal(true)
  scheduleSave()
}, { deep: true })
function scheduleSave(delay = 1500) {
  if (saveTimer) clearTimeout(saveTimer)
  saveTimer = setTimeout(() => void saveNow(), delay)
}
async function saveNow(force = false) {
  saveTimer = null
  if (!editable.value || (conflict.value && !force)) return
  const json = JSON.stringify(d)
  saveState.value = 'saving'
  try {
    const res = await $fetch<{ draft: ServerDraft, conflict: boolean }>(`/api/missions/${props.missionId}/aar-draft`, {
      method: 'PUT',
      body: { data: JSON.parse(json), rev: rev.value, force },
    })
    if (res.conflict) {
      conflict.value = { theirs: res.draft, mine: JSON.parse(json) as Draft }
      saveState.value = ''
      return
    }
    setSaved(res.draft)
    conflict.value = null
    lastJson = json
    // Während des Speicherns weitergetippt: lokal ungespeichert lassen, der Watcher speichert nach
    writeLocal(JSON.stringify(d) !== json)
    saveState.value = 'saved'
  }
  catch {
    saveState.value = 'error'
    if (editable.value) scheduleSave(10_000)
  }
}
/* Konflikt lösen: Stand der anderen Person übernehmen oder den eigenen bewusst darüberschreiben */
function takeTheirs() {
  const c = conflict.value
  if (!c) return
  conflict.value = null
  setSaved(c.theirs)
  apply(c.theirs.data as Draft)
  writeLocal(false)
}
async function keepMine() {
  const c = conflict.value
  if (!c) return
  apply(c.mine)
  await saveNow(true)
}
onBeforeUnmount(() => {
  if (saveTimer) {
    clearTimeout(saveTimer)
    void saveNow()
  }
})
async function resetDraft() {
  if (saveTimer) clearTimeout(saveTimer)
  saveTimer = null
  conflict.value = null
  if (import.meta.client) localStorage.removeItem(draftKey.value)
  if (rev.value) {
    try {
      await $fetch(`/api/missions/${props.missionId}/aar-draft`, { method: 'DELETE' })
    }
    catch (e) {
      toast.add({ title: apiError(e).message, color: 'error' })
      return
    }
  }
  rev.value = 0
  savedInfo.value = null
  saveState.value = ''
  if (f.value) f.value.draft = null
  initDraft()
}
/* Kommen/Gehen während der Mission: aktuelle Uhrzeit eintragen */
const nowHm = () => berlinTime(new Date())

/* Nachschlagen */
const nameOf = (id: number) => f.value?.members.find(m => m.id === id)?.callsign ?? 'Ehemaliges Mitglied'
const slots = computed(() => f.value?.groups.flatMap(g => g.slots.map(x => ({ ...x, groupId: g.id }))) ?? [])
const slotOf = (id: number | null) => slots.value.find(x => x.slotId === id)
const roleOf = (id: number) => f.value?.roles.find(r => r.id === id)
const areaName = (id: number | null | undefined) => f.value?.areas.find(a => a.id === id)?.name ?? '—'
const kiArea = () => (abortRule.value === 'core_inf' ? f.value?.end.kiAreaId ?? null : null)
const rowArea = (r: Row) => kiArea() ?? r.areaId ?? slotOf(r.slotId)?.areaId ?? (r.newSlot ? roleOf(r.newSlot.roleId)?.areaId : null) ?? null
const rowRole = (r: Row) => {
  const sl = slotOf(r.slotId)
  if (sl) return sl.label
  const g = f.value?.groups.find(x => x.id === r.newSlot?.groupId)
  return `${g?.name ?? ''} – ${roleOf(r.newSlot?.roleId ?? 0)?.name ?? ''} (neuer Slot)`
}

/* Abbruch: Stundenregel wirkt auf Gutschrift, Bereich und Ende (Vorschlag) */
const abortRule = computed(() => (d.aborted ? (d.abortHours ?? null) as AbortHours | null : null))
const abortHint = computed(() => f.value?.end.options.find(o => o.key === d.abortHours)?.hint ?? '')
function setAbortHours(k: string) {
  d.abortHours = k
  // Bei vorzeitigem Ende: „Normale Zeit“ rechnet bis zum geplanten Ende, die anderen bis zum Abbruch
  if (f.value?.end.early) d.end = k === 'normal' ? f.value.end.plannedEnd : f.value.end.actualEnd
}

/* Gutschrift (Abschnitt 4) */
const type = computed(() => f.value?.type ?? 'main_event')
/* Feedback-Pflicht: bei Hauptevent und Manöver immer, sonst entscheidet, wer den AAR schreibt (AAR Schritt 2) */
const fbAlways = computed(() => FEEDBACK_ALWAYS_REQUIRED.includes(type.value as EventType))
const fbRequired = computed({
  get: () => d.feedbackRequired ?? feedbackRequiredDefault(type.value as EventType),
  set: (v: boolean) => { d.feedbackRequired = v },
})
const credit = computed(() => aarCredit(type.value, d.start, d.end, d.factor, false, abortRule.value))
/* WUN-47: Faktor ≠ 1 ohne „Alle Missionen verwalten“ wartet auf Genehmigung */
const factorPending = computed(() => !!f.value && factorNeedsApproval(type.value, d.factor, abortRule.value, f.value.factorFree))
const timeBad = computed(() => !/^\d{1,2}:\d{2}$/.test(d.start) || !/^\d{1,2}:\d{2}$/.test(d.end))
const rowCredit = (r: Row) => (r.from || r.to) ? partCredit(d.start, d.end, r.from, r.to, credit.value.factor) : credit.value.credit
const present = computed(() => d.rows.filter(r => r.present))
const partial = computed(() => present.value.filter(r => (r.from || r.to) && rowCredit(r) !== credit.value.credit))
const creditKind = computed(() => (type.value === 'training' ? 'Ausbildungszeit' : 'Spielzeit'))

/* Anwesenheit (Abschnitt 2) */
const groupsView = computed(() => (f.value?.groups ?? []).map(g => ({
  id: g.id,
  name: g.name,
  rows: d.rows.filter(r => (r.slotId != null ? slotOf(r.slotId)?.groupId === g.id : r.newSlot?.groupId === g.id)),
})).filter(g => g.rows.length))
const occupied = computed(() => new Set(present.value.filter(r => r.slotId != null).map(r => r.slotId!)))
const open = reactive<Record<number, '' | 'time' | 'move'>>({})
const mv = reactive<Record<number, { target: string, roleId: number | '', areaId: number | '' }>>({})
function targetOpts(self?: Row) {
  const out = slots.value
    .filter(x => !occupied.value.has(x.slotId) || x.slotId === self?.slotId)
    .map((x) => {
      const owner = d.rows.find(r => r.planned && r.slotId === x.slotId && !r.present)
      return { v: `s:${x.slotId}`, l: owner ? `${x.label} (statt ${nameOf(owner.memberId)})` : `${x.label} (frei)` }
    })
  for (const g of f.value?.groups ?? []) out.push({ v: `n:${g.id}`, l: `${g.name} – neuer Slot …` })
  return out
}
function toggleMove(r: Row) {
  open[r.memberId] = open[r.memberId] === 'move' ? '' : 'move'
  mv[r.memberId] = { target: r.slotId != null ? `s:${r.slotId}` : `n:${r.newSlot?.groupId ?? ''}`, roleId: r.newSlot?.roleId ?? '', areaId: r.areaId ?? '' }
}
function applyTarget(r: Row, target: string, roleId: number | '', areaId: number | ''): string | null {
  if (target.startsWith('s:')) {
    const id = Number(target.slice(2))
    if (occupied.value.has(id) && id !== r.slotId) return 'Der Slot ist schon besetzt.'
    r.slotId = id
    r.newSlot = null
  }
  else if (target.startsWith('n:')) {
    if (!roleId) return 'Für den neuen Slot eine Rolle wählen.'
    r.slotId = null
    r.newSlot = { groupId: Number(target.slice(2)), roleId }
  }
  else {
    return 'Slot wählen.'
  }
  r.areaId = areaId === '' ? null : areaId
  return null
}
const mvErr = reactive<Record<number, string>>({})
function applyMove(r: Row) {
  const m = mv[r.memberId]!
  const before = r.slotId
  const err = applyTarget(r, m.target, m.roleId, m.areaId)
  mvErr[r.memberId] = err ?? ''
  if (err) return
  if (r.planned && r.slotId !== before) r.change = 'moved'
  open[r.memberId] = ''
}
const toggleErr = ref('')
function togglePresent(r: Row) {
  toggleErr.value = ''
  if (!r.planned) {
    d.rows = d.rows.filter(x => x !== r)
    return
  }
  if (!r.present && r.slotId != null && occupied.value.has(r.slotId)) {
    toggleErr.value = `Der Slot von ${nameOf(r.memberId)} ist inzwischen besetzt. Erst umsetzen, dann auf „Erschienen“ stellen.`
    return
  }
  r.present = !r.present
}

/* Nachslotten */
const late = reactive<{ memberId: number | '', target: string, roleId: number | '', areaId: number | '' }>({ memberId: '', target: '', roleId: '', areaId: '' })
const lateMsg = ref('')
const lateMembers = computed(() => (f.value?.members ?? []).filter(m => !d.rows.some(r => r.memberId === m.id && (r.present || !r.planned))))
function addLate() {
  if (!late.memberId) {
    lateMsg.value = 'Mitglied wählen.'
    return
  }
  const existing = d.rows.find(r => r.memberId === late.memberId)
  const r: Row = existing ?? { memberId: late.memberId, planned: false, present: true, slotId: null, newSlot: null, areaId: null, from: '', to: '', change: 'late' }
  const err = applyTarget(r, late.target, late.roleId, late.areaId)
  if (err) {
    lateMsg.value = err
    return
  }
  if (existing) {
    existing.present = true
    existing.change = 'moved'
  }
  else {
    d.rows.push(r)
  }
  lateMsg.value = ''
  Object.assign(late, { memberId: '', target: '', roleId: '', areaId: '' })
}

/* Fehlen */
const absentees = computed(() => {
  const x = f.value
  if (!x) return []
  const keys = new Map(x.planned.map(p => [p.memberId, p]))
  const defs = aarAbsentees({
    type: type.value,
    present: new Set(present.value.map(r => r.memberId)),
    planned: d.rows.filter(r => r.planned).map(r => ({ memberId: r.memberId, roleId: keys.get(r.memberId)?.roleId ?? null, roleLabel: keys.get(r.memberId)?.roleLabel ?? '' })),
    members: x.drill,
  })
  return defs.map((a) => {
    const o = d.absences[a.memberId]
    return o && a.status !== 'open' ? { ...a, status: o.status as AbsenceStatus, reason: o.reason } : a
  })
})
const absCount = computed(() => {
  const u = absentees.value.filter(a => a.status === 'unexcused').length
  const o = absentees.value.filter(a => a.status === 'open').length
  return `${u} unentschuldigt · ${absentees.value.length - u - o} entschuldigt${o ? ` · ${o} offen` : ''}`
})
const noteOpen = reactive<Record<number, boolean>>({})
function setAbs(memberId: number, status: 'unexcused' | 'excused') {
  const cur = absentees.value.find(a => a.memberId === memberId)
  d.absences[memberId] = { status, reason: d.absences[memberId]?.reason ?? cur?.reason ?? '' }
}
function setReason(memberId: number, reason: string) {
  const cur = absentees.value.find(a => a.memberId === memberId)!
  d.absences[memberId] = { status: (d.absences[memberId]?.status ?? cur.status) as 'unexcused' | 'excused', reason }
}

/* Verlauf */
const tl = reactive({ time: '', text: '' })
function addTl() {
  if (!tl.text.trim()) return
  d.timeline.push({ time: tl.time, text: tl.text.trim() })
  d.timeline.sort((a, b) => a.time.localeCompare(b.time))
  Object.assign(tl, { time: '', text: '' })
}

/* Zusätzliche Ausbildungszeit (Manöver, Ausbildung) */
const mx = reactive<{ areaId: number | '', hours: string }>({ areaId: '', hours: '' })
const mxErr = ref('')
function addMx() {
  const h = Number.parseFloat(mx.hours.replace(',', '.'))
  if (!mx.areaId || !(h > 0) || h > 100) {
    mxErr.value = 'Bereich wählen und Stunden über 0 eintragen.'
    return
  }
  d.extra.push({ areaId: mx.areaId, hours: Math.round(h * 100) / 100 })
  mxErr.value = ''
  Object.assign(mx, { areaId: '', hours: '' })
}

/* Beförderungen */
const promoAllowed = computed(() => type.value === 'main_event' || type.value === 'drill')
const plansHere = computed(() => (f.value?.plans ?? []).filter(p => present.value.some(r => r.memberId === p.memberId)))
function togglePron(id: number) {
  d.pronounce = d.pronounce.includes(id) ? d.pronounce.filter(x => x !== id) : [...d.pronounce, id]
}
/* Veröffentlichen */
/* Kopf wie der spätere Einsatzbericht: Kennzahlen und was vor dem Veröffentlichen noch fehlt */
const resultLabel = computed(() => AAR_RESULTS.find(r => r.key === d.result)?.label ?? '')
const checks = computed(() => [
  { ok: !!d.result, label: 'Ergebnis gewählt' },
  { ok: !!d.summary.trim(), label: 'Zusammenfassung geschrieben' },
  { ok: !timeBad.value, label: 'Beginn und Ende eingetragen' },
  { ok: !absentees.value.some(a => a.status === 'open'), label: 'Fehlen geklärt' },
])

const busy = ref(false)
async function publish() {
  if (timeBad.value) {
    toast.add({ title: 'Bitte Beginn und Ende als Uhrzeit eintragen.', color: 'error' })
    return
  }
  if (d.aborted && f.value?.end.options.length && !d.abortHours) {
    toast.add({ title: 'Abgebrochen: Bitte wählen, wie die Stunden gutgeschrieben werden.', color: 'error' })
    return
  }
  if (!f.value?.canPublish) {
    toast.add({ title: 'Veröffentlichen geht erst nach Missionsende.', color: 'error' })
    return
  }
  if (saveTimer) clearTimeout(saveTimer)
  saveTimer = null
  busy.value = true
  try {
    const res = await $fetch<{ operationId: number }>(`/api/missions/${props.missionId}/aar`, {
      method: 'POST',
      body: {
        result: d.result,
        summary: d.summary,
        timeline: d.timeline,
        start: d.start,
        end: d.end,
        factor: d.factor,
        seats: present.value.map(r => ({ memberId: r.memberId, slotId: r.slotId, newSlot: r.newSlot, areaId: r.areaId, from: r.from, to: r.to })),
        absences: absentees.value.filter(a => a.status !== 'open' && d.absences[a.memberId]).map(a => ({ memberId: a.memberId, status: a.status, reason: a.reason })),
        extraTraining: d.extra,
        pronounce: d.pronounce.filter(id => plansHere.value.some(p => p.id === id)),
        abort: d.aborted ? { hours: d.abortHours ?? null, reason: d.abortReason ?? '' } : null,
        feedbackRequired: fbAlways.value ? true : fbRequired.value,
        extraFeedback: type.value !== 'training' && !!d.extraFeedback,
      },
    })
    if (import.meta.client) localStorage.removeItem(draftKey.value)
    toast.add({ title: factorPending.value ? 'AAR veröffentlicht – der Faktor wartet auf Genehmigung, bis dahin zählt Faktor 1' : 'AAR veröffentlicht', color: 'success' })
    emit('published', res.operationId)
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
  <EuNotice
    v-if="error || !f"
    variant="danger"
  >
    Der AAR konnte nicht geladen werden.
  </EuNotice>

  <!-- Schon veröffentlicht -->
  <EuCard
    v-else-if="f.published"
    label="AFTER ACTION REPORT · VERÖFFENTLICHT"
  >
    <div class="flex flex-wrap items-center gap-4 p-5">
      <p class="m-0 text-ink-soft">
        Der AAR ist veröffentlicht, die Mission archiviert. Ergebnis, Besetzung, Feedback und Nachbearbeitung findest du beim Einsatz.
      </p>
      <EuButton
        variant="primary"
        :to="`/portal/einsaetze/${f.operationId}`"
        data-testid="aar-to-event"
      >
        Zum Einsatz
      </EuButton>
    </div>
  </EuCard>

  <!-- Vor Missionsende -->
  <EuCard
    v-else-if="!f.open"
    data-testid="aar-closed"
  >
    <div class="flex flex-col gap-2 p-6">
      <EuLabel>AFTER ACTION REPORT · NOCH NICHT VERFÜGBAR</EuLabel>
      <h2 class="m-0 font-display text-[22px] font-semibold">
        Wird beim Einsatz am {{ dateText }} angelegt
      </h2>
      <p class="m-0 text-ink-muted">
        Ab Missionsbeginn{{ startText ? ` (${startText})` : '' }} öffnet sich hier das AAR-Formular für Hauptzeus und Missionsbauer – Anwesenheit und Verlauf lassen sich schon während der Mission eintragen. Veröffentlicht wird nach Missionsende ({{ timeText }}). Die Besetzung aus der Slotliste wird übernommen.
      </p>
    </div>
  </EuCard>

  <EuNotice
    v-else-if="!f.mayEdit"
    variant="plain"
    data-testid="aar-not-mine"
  >
    Der AAR steht noch aus. Ihn schreiben der Hauptzeus, der Missionsbauer und wer „Alle Missionen verwalten“ hat.
  </EuNotice>

  <!-- Formular -->
  <div
    v-else
    class="flex flex-col gap-5"
    data-testid="aar-form"
  >
    <div class="flex flex-wrap items-center justify-between gap-3">
      <p class="m-0 text-[14px] text-ink-soft">
        AAR-Entwurf · {{ f.running ? 'Mission läuft' : 'Einsatz beendet' }}. Nur Zeus, Missionsbauer und wer „Alle Missionen verwalten“ hat, sehen dieses Formular.
        <span
          v-if="f.deadline"
          :class="f.overdue ? 'text-danger-text' : 'text-warn-text'"
        >Frist: {{ fmtWhen(f.deadline) }}{{ f.overdue ? ' – überschritten, neue Missionen sind gesperrt' : '' }}.</span>
      </p>
      <div class="flex flex-wrap items-center gap-3">
        <span
          class="font-mono text-[11px]"
          :class="saveState === 'error' ? 'text-danger-text' : 'text-ink-muted'"
          data-testid="aar-save-state"
        >
          <template v-if="saveState === 'saving'">SPEICHERT …</template>
          <template v-else-if="saveState === 'error'">NICHT GESPEICHERT – NEUER VERSUCH GLEICH</template>
          <template v-else-if="savedInfo">ZWISCHENSTAND {{ savedInfo.at }}{{ savedInfo.by ? ` · ${savedInfo.by}` : '' }}</template>
        </span>
        <EuButton
          variant="ghost"
          size="s"
          data-testid="aar-reset"
          @click="resetDraft"
        >
          Entwurf verwerfen
        </EuButton>
      </div>
    </div>

    <EuNotice
      v-if="f.running"
      variant="info"
      data-testid="aar-running"
    >
      Die Mission läuft. Trag Anwesenheit, Kommen/Gehen und Verlauf schon jetzt ein – alles wird automatisch zwischengespeichert, auch für die anderen, die den AAR schreiben. Veröffentlichen geht nach Missionsende; Ende und Stunden kannst du dann noch anpassen.
    </EuNotice>
    <EuNotice
      v-if="conflict"
      variant="warn"
      data-testid="aar-conflict"
    >
      <div class="flex flex-wrap items-center gap-3">
        <span>{{ conflict.theirs.updatedBy || 'Jemand anderes' }} hat den AAR um {{ berlinTime(conflict.theirs.updatedAt) }} gespeichert. Deine letzten Eingaben sind noch nicht gespeichert.</span>
        <EuButton
          size="s"
          data-testid="aar-conflict-theirs"
          @click="takeTheirs"
        >
          Deren Stand laden
        </EuButton>
        <EuButton
          size="s"
          variant="ghost"
          data-testid="aar-conflict-mine"
          @click="keepMine"
        >
          Meinen Stand behalten
        </EuButton>
      </div>
    </EuNotice>

    <!-- Kennzahlen wie im veröffentlichten Einsatzbericht; die Felder darunter füllen sie -->
    <section
      class="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-px overflow-hidden rounded-md border border-line bg-line"
      data-testid="aar-report-stats"
    >
      <div class="flex flex-col gap-1 bg-surface-200 px-4 py-3">
        <EuLabel>ERGEBNIS</EuLabel>
        <strong
          class="font-display text-[22px] uppercase"
          :class="resultLabel ? '' : 'text-ink-dim'"
        >{{ resultLabel || 'offen' }}</strong>
      </div>
      <div class="flex flex-col gap-1 bg-surface-200 px-4 py-3">
        <EuLabel>{{ creditKind.toUpperCase() }} JE TEILNEHMER</EuLabel>
        <strong class="font-display text-[22px]">{{ timeBad ? '–' : fmtHours(credit.credit) }}</strong>
      </div>
      <div class="flex flex-col gap-1 bg-surface-200 px-4 py-3">
        <EuLabel>ANWESEND</EuLabel>
        <strong class="font-display text-[22px]">{{ present.length }}<span class="text-[14px] text-ink-muted"> / {{ d.rows.length }}</span></strong>
      </div>
      <div class="flex flex-col gap-1 bg-surface-200 px-4 py-3">
        <EuLabel>FEHLEN</EuLabel>
        <span class="text-[13px] text-ink-soft">{{ absentees.length ? absCount : 'niemand' }}</span>
      </div>
      <div class="flex flex-col gap-1.5 bg-surface-200 px-4 py-3">
        <EuLabel>VOR DEM VERÖFFENTLICHEN</EuLabel>
        <ul class="m-0 flex list-none flex-col gap-0.5 p-0 text-[12px]">
          <li
            v-for="c in checks"
            :key="c.label"
            :class="c.ok ? 'text-ok-text' : 'text-ink-muted'"
          >
            <EuGlyph :name="c.ok ? 'check' : 'circle'" /> {{ c.label }}
          </li>
        </ul>
      </div>
    </section>

    <div class="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_400px]">
      <div class="flex min-w-0 flex-col gap-5">
        <!-- 1 Ergebnis -->
        <EuCard label="1 · ERGEBNIS & ZUSAMMENFASSUNG">
          <div class="flex flex-col gap-4 p-5">
            <div
              class="flex flex-wrap gap-1.5"
              role="group"
              aria-label="Ergebnis"
            >
              <EuButton
                v-for="r in AAR_RESULTS"
                :key="r.key"
                size="s"
                :aria-pressed="d.result === r.key"
                :data-testid="`aar-result-${r.key}`"
                @click="d.result = d.result === r.key ? null : r.key"
              >
                {{ r.label }}
              </EuButton>
            </div>
            <EuField label="Zusammenfassung (Hauptzeus)">
              <EuInput
                v-model="d.summary"
                as="textarea"
                rows="4"
                placeholder="Verlauf in 3–5 Sätzen: Auftrag, Schlüsselmomente, Verluste."
                data-testid="aar-summary"
              />
            </EuField>
          </div>
        </EuCard>

        <!-- 2 Anwesenheit -->
        <EuCard>
          <template #head>
            <EuLabel>2 · ANWESENHEIT & SLOTS</EuLabel>
          </template>
          <template #aside>
            <span class="font-mono text-[11px] text-ink-muted">{{ present.length }} anwesend</span>
          </template>
          <div class="flex flex-col gap-4 p-5">
            <EuNotice
              v-if="toggleErr"
              variant="warn"
            >
              {{ toggleErr }}
            </EuNotice>
            <p
              v-if="!groupsView.length"
              class="m-0 text-[13px] text-ink-muted"
            >
              Niemand war geslottet. Teilnehmer unten nachslotten.
            </p>
            <div
              v-for="g in groupsView"
              :key="g.id"
              class="rounded-md border border-line border-t-[3px] border-t-accent bg-bg px-3 pt-2"
            >
              <div class="mb-1.5 flex items-baseline justify-between gap-2 border-b border-line pb-1.5">
                <span class="font-display text-[15px] font-semibold">{{ g.name }}</span>
                <span class="font-mono text-[11px] text-ink-muted">{{ g.rows.filter(r => r.present).length }} / {{ g.rows.length }}</span>
              </div>
              <ul class="m-0 flex list-none flex-col p-0">
                <li
                  v-for="r in g.rows"
                  :key="r.memberId"
                  class="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-line/60 py-2 last:border-b-0"
                  :class="r.present ? '' : 'opacity-60'"
                  :data-testid="`aar-row-${nameOf(r.memberId)}`"
                >
                  <span class="min-w-0">
                    <span class="text-[14px] font-semibold">{{ nameOf(r.memberId) }}</span><br>
                    <span class="text-[12px] text-ink-muted">{{ rowRole(r) }} · {{ areaName(rowArea(r)) }}</span>
                    <template v-if="r.change">
                      <br><span class="font-mono text-[10px] text-gold-text">{{ r.change === 'late' ? 'NACHGESLOTTET' : 'UMGESETZT' }}</span>
                    </template>
                    <template v-if="!r.present">
                      <br><span class="font-mono text-[10px] text-danger-text">NICHT ERSCHIENEN</span>
                    </template>
                    <template v-if="r.present && (r.from || r.to)">
                      <br><span class="font-mono text-[11px] text-warn-text"><EuGlyph name="clock" /> {{ r.from || d.start }}–{{ r.to || d.end }} · {{ fmtHours(rowCredit(r)) }}</span>
                    </template>
                  </span>
                  <span class="flex flex-wrap gap-1.5">
                    <EuButton
                      v-if="r.present"
                      size="s"
                      variant="ghost"
                      title="Später gekommen oder früher gegangen?"
                      :data-testid="`aar-time-${nameOf(r.memberId)}`"
                      @click="open[r.memberId] = open[r.memberId] === 'time' ? '' : 'time'"
                    >
                      <EuGlyph name="clock" /> Zeit
                    </EuButton>
                    <EuButton
                      v-if="r.present"
                      size="s"
                      variant="ghost"
                      @click="toggleMove(r)"
                    >
                      Slot ändern
                    </EuButton>
                    <EuButton
                      size="s"
                      :variant="r.present ? 'secondary' : 'accent'"
                      :data-testid="`aar-toggle-${nameOf(r.memberId)}`"
                      @click="togglePresent(r)"
                    >
                      {{ !r.planned ? 'Austragen' : r.present ? 'Nicht erschienen' : 'Erschienen' }}
                    </EuButton>
                  </span>
                  <div
                    v-if="r.present && open[r.memberId] === 'time'"
                    class="flex w-full flex-wrap items-end gap-2"
                  >
                    <EuField
                      label="Gekommen"
                      size="s"
                    >
                      <EuInput
                        v-model="r.from"
                        type="time"
                        size="s"
                        :data-testid="`aar-from-${nameOf(r.memberId)}`"
                      />
                    </EuField>
                    <EuField
                      label="Gegangen"
                      size="s"
                    >
                      <EuInput
                        v-model="r.to"
                        type="time"
                        size="s"
                        :data-testid="`aar-to-${nameOf(r.memberId)}`"
                      />
                    </EuField>
                    <template v-if="f.running">
                      <EuButton
                        size="s"
                        :data-testid="`aar-from-now-${nameOf(r.memberId)}`"
                        @click="r.from = nowHm()"
                      >
                        Kommt jetzt
                      </EuButton>
                      <EuButton
                        size="s"
                        :data-testid="`aar-to-now-${nameOf(r.memberId)}`"
                        @click="r.to = nowHm()"
                      >
                        Geht jetzt
                      </EuButton>
                    </template>
                    <EuButton
                      size="s"
                      variant="ghost"
                      @click="r.from = ''; r.to = ''"
                    >
                      Volle Zeit
                    </EuButton>
                    <span class="text-[11px] text-ink-dim">Leer = ab Beginn bzw. bis Ende ({{ d.start }}–{{ d.end }}).</span>
                  </div>
                  <div
                    v-if="r.present && open[r.memberId] === 'move' && mv[r.memberId]"
                    class="flex w-full flex-wrap items-end gap-2"
                  >
                    <EuField
                      label="Neuer Slot"
                      size="s"
                    >
                      <EuInput
                        v-model="mv[r.memberId]!.target"
                        as="select"
                        size="s"
                      >
                        <option
                          v-for="o in targetOpts(r)"
                          :key="o.v"
                          :value="o.v"
                        >
                          {{ o.l }}
                        </option>
                      </EuInput>
                    </EuField>
                    <EuField
                      v-if="mv[r.memberId]!.target.startsWith('n:')"
                      label="Rolle"
                      size="s"
                    >
                      <EuInput
                        v-model="mv[r.memberId]!.roleId"
                        as="select"
                        size="s"
                      >
                        <option value="">
                          Rolle wählen …
                        </option>
                        <option
                          v-for="ro in f.roles"
                          :key="ro.id"
                          :value="ro.id"
                        >
                          {{ ro.name }}
                        </option>
                      </EuInput>
                    </EuField>
                    <EuField
                      label="Bereich (Stundenkonto)"
                      size="s"
                    >
                      <EuInput
                        v-model="mv[r.memberId]!.areaId"
                        as="select"
                        size="s"
                      >
                        <option value="">
                          aus dem Slot
                        </option>
                        <option
                          v-for="a in f.areas"
                          :key="a.id"
                          :value="a.id"
                        >
                          {{ a.name }}
                        </option>
                      </EuInput>
                    </EuField>
                    <EuButton
                      size="s"
                      variant="accent"
                      @click="applyMove(r)"
                    >
                      Übernehmen
                    </EuButton>
                    <span
                      v-if="mvErr[r.memberId]"
                      class="text-[12px] text-warn-text"
                    >{{ mvErr[r.memberId] }}</span>
                  </div>
                </li>
              </ul>
            </div>

            <div class="flex flex-col gap-2.5 border-t border-line pt-4">
              <EuLabel>NACHSLOTTEN</EuLabel>
              <div class="flex flex-wrap items-end gap-2">
                <EuField
                  label="Mitglied"
                  size="s"
                >
                  <EuInput
                    v-model="late.memberId"
                    as="select"
                    size="s"
                    data-testid="aar-late-member"
                  >
                    <option value="">
                      Mitglied wählen …
                    </option>
                    <option
                      v-for="m in lateMembers"
                      :key="m.id"
                      :value="m.id"
                    >
                      {{ m.callsign }}
                    </option>
                  </EuInput>
                </EuField>
                <EuField
                  label="Slot"
                  size="s"
                >
                  <EuInput
                    v-model="late.target"
                    as="select"
                    size="s"
                    data-testid="aar-late-target"
                  >
                    <option value="">
                      Slot wählen …
                    </option>
                    <option
                      v-for="o in targetOpts()"
                      :key="o.v"
                      :value="o.v"
                    >
                      {{ o.l }}
                    </option>
                  </EuInput>
                </EuField>
                <EuField
                  v-if="late.target.startsWith('n:')"
                  label="Rolle (neuer Slot)"
                  size="s"
                >
                  <EuInput
                    v-model="late.roleId"
                    as="select"
                    size="s"
                    data-testid="aar-late-role"
                  >
                    <option value="">
                      Rolle wählen …
                    </option>
                    <option
                      v-for="ro in f.roles"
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
                    v-model="late.areaId"
                    as="select"
                    size="s"
                  >
                    <option value="">
                      aus dem Slot
                    </option>
                    <option
                      v-for="a in f.areas"
                      :key="a.id"
                      :value="a.id"
                    >
                      {{ a.name }}
                    </option>
                  </EuInput>
                </EuField>
                <EuButton
                  size="s"
                  variant="accent"
                  data-testid="aar-late-add"
                  @click="addLate"
                >
                  Nachslotten
                </EuButton>
              </div>
              <span
                v-if="lateMsg"
                class="text-[13px] text-warn-text"
              >{{ lateMsg }}</span>
              <span class="text-[12px] text-ink-dim">Wähle einen freien Slot, den Slot eines Nicht-Erschienenen oder lege im Team einen neuen Slot an. Der Bereich kommt aus dem Slot und lässt sich ändern.</span>
            </div>

            <div
              class="flex flex-col gap-2.5 border-t border-line pt-4"
              data-testid="aar-absences"
            >
              <div class="flex flex-wrap items-center gap-2">
                <EuLabel>FEHLEN</EuLabel>
                <span
                  v-if="absentees.length"
                  class="font-mono text-[11px] text-ink-muted"
                >{{ absCount }}</span>
              </div>
              <span class="text-[12px] text-ink-dim">
                Geslottet und nicht erschienen gilt als unentschuldigt.<template v-if="type === 'drill'"> Beim Manöver zusätzlich alle Mitglieder außer Anwärtern und Reservisten; mit Abmeldung samt Grund oder Urlaub entschuldigt.</template>
                Wer doch da war: oben nachslotten bzw. auf „Erschienen“ setzen. Unentschuldigtes Fehlen kommt in die Personalakte.
              </span>
              <span
                v-if="!absentees.length"
                class="text-[13px] text-ink-muted"
              >Niemand fehlt.</span>
              <ul class="m-0 flex list-none flex-col gap-1.5 p-0">
                <li
                  v-for="a in absentees"
                  :key="a.memberId"
                  class="flex flex-wrap items-center justify-between gap-2"
                  :data-testid="`aar-abs-${nameOf(a.memberId)}`"
                >
                  <span class="text-[13px]">
                    <strong class="font-semibold">{{ nameOf(a.memberId) }}</strong><br>
                    <span class="text-[11px] text-ink-muted">{{ a.info }}{{ a.reason ? ` · ${a.reason}` : '' }}</span>
                  </span>
                  <EuChip
                    v-if="a.status === 'open'"
                    variant="gold"
                    size="s"
                    title="Wird gesetzt, sobald die Abmeldung bestätigt oder abgelehnt ist"
                  >
                    Abmeldung offen
                  </EuChip>
                  <span
                    v-else
                    class="flex gap-1"
                  >
                    <EuButton
                      size="s"
                      :aria-pressed="a.status === 'unexcused'"
                      @click="setAbs(a.memberId, 'unexcused')"
                    >
                      Unentsch.
                    </EuButton>
                    <EuButton
                      size="s"
                      :aria-pressed="a.status === 'excused'"
                      :data-testid="`aar-abs-excuse-${nameOf(a.memberId)}`"
                      @click="setAbs(a.memberId, 'excused')"
                    >
                      Entsch.
                    </EuButton>
                    <EuButton
                      v-if="!noteOpen[a.memberId]"
                      size="s"
                      variant="ghost"
                      title="Vermerk hinzufügen"
                      @click="noteOpen[a.memberId] = true"
                    >
                      + Vermerk
                    </EuButton>
                  </span>
                  <EuInput
                    v-if="noteOpen[a.memberId] && a.status !== 'open'"
                    :value="a.reason"
                    size="s"
                    class="w-full"
                    placeholder="Grund / Vermerk"
                    @change="(e: Event) => setReason(a.memberId, (e.target as HTMLInputElement).value)"
                  />
                </li>
              </ul>
            </div>
          </div>
        </EuCard>

        <!-- 3 Verlauf -->
        <EuCard label="3 · VERLAUF">
          <div class="flex flex-col gap-3 p-5">
            <ol
              v-if="d.timeline.length"
              class="m-0 flex list-none flex-col gap-1.5 p-0"
              data-testid="aar-timeline"
            >
              <li
                v-for="(t, i) in d.timeline"
                :key="i"
                class="flex items-baseline gap-3 text-[14px]"
              >
                <span class="w-12 shrink-0 font-mono text-[12px] text-ink-muted">{{ t.time || '—' }}</span>
                <span class="min-w-0 flex-1">{{ t.text }}</span>
                <button
                  type="button"
                  class="cursor-pointer border-0 bg-transparent text-danger-text"
                  :aria-label="`Eintrag ${t.text} entfernen`"
                  @click="d.timeline.splice(i, 1)"
                >
                  ×
                </button>
              </li>
            </ol>
            <div class="grid grid-cols-[110px_minmax(0,1fr)_auto] items-end gap-2 max-sm:grid-cols-1">
              <EuField label="Uhrzeit">
                <EuInput
                  v-model="tl.time"
                  type="time"
                  data-testid="aar-tl-time"
                />
              </EuField>
              <EuField label="Ereignis">
                <EuInput
                  v-model="tl.text"
                  placeholder="z. B. Phase 2 – Brücke gesichert"
                  data-testid="aar-tl-text"
                  @keydown.enter.prevent="addTl"
                />
              </EuField>
              <EuButton
                data-testid="aar-tl-add"
                @click="addTl"
              >
                Eintrag hinzufügen
              </EuButton>
            </div>
          </div>
        </EuCard>
      </div>

      <aside class="flex min-w-0 flex-col gap-4">
        <!-- 4 Gutschrift -->
        <EuCard label="4 · EINSATZZEIT-GUTSCHRIFT">
          <div class="flex flex-col gap-3 p-5">
            <!-- Feedback-Pflicht -->
            <div
              v-if="!fbAlways"
              class="flex flex-col gap-1 border-b border-line pb-3"
            >
              <EuCheckLabel
                v-model="fbRequired"
                data-testid="aar-feedback-required"
              >
                Feedback ist Pflicht
              </EuCheckLabel>
              <p class="m-0 text-[12px] text-ink-muted">
                {{ fbRequired ? 'Die Zeit hängt am Feedbackbogen (Zeitstaffel, sobald aktiv).' : 'Feedback ist freiwillig, alle bekommen ihre Zeit sofort.' }}
              </p>
            </div>
            <!-- Zusatzblock im Feedbackbogen (AAR Schritt 3) -->
            <div
              v-if="type !== 'training'"
              class="flex flex-col gap-1 border-b border-line pb-3"
            >
              <EuCheckLabel
                v-model="d.extraFeedback"
                data-testid="aar-extra-feedback"
              >
                Zusatzfragen zu Story & Hintergrund
              </EuCheckLabel>
              <p class="m-0 text-[12px] text-ink-muted">
                Der Feedbackbogen fragt dann auch Story, Hintergrund, Einsatzziele und „Was kann der Zeus verbessern?“ ab.
              </p>
            </div>
            <!-- Abbruch -->
            <div
              class="flex flex-col gap-2.5 border-b border-line pb-3"
              data-testid="aar-abort"
            >
              <EuCheckLabel
                v-model="d.aborted"
                data-testid="aar-aborted"
              >
                Mission abgebrochen
              </EuCheckLabel>
              <p
                v-if="f.end.early"
                class="m-0 text-[12px] text-ink-muted"
              >
                {{ f.end.aborted ? 'Abgebrochen' : 'Vorzeitig beendet' }} um {{ f.end.actualEnd }} Uhr (geplant bis {{ f.end.plannedEnd }} Uhr).
              </p>
              <p
                v-else-if="f.end.overtime"
                class="m-0 text-[12px] text-ink-muted"
                data-testid="aar-overtime"
              >
                {{ f.end.aborted ? 'Abgebrochen' : 'Beendet' }} um {{ f.end.actualEnd }} Uhr, geplant war {{ f.end.plannedEnd }} Uhr (überzogen). Das Ende unten ist das tatsächliche; bei Bedarf anpassen.
              </p>
              <template v-if="d.aborted">
                <EuField
                  label="Grund (optional)"
                  size="s"
                >
                  <EuInput
                    v-model="d.abortReason"
                    size="s"
                    maxlength="512"
                    placeholder="Warum wurde abgebrochen?"
                    data-testid="aar-abort-reason"
                  />
                </EuField>
                <template v-if="f.end.options.length">
                  <div
                    class="flex flex-wrap gap-1.5"
                    role="group"
                    aria-label="Stunden bei Abbruch"
                  >
                    <EuButton
                      v-for="o in f.end.options"
                      :key="o.key"
                      size="s"
                      :aria-pressed="d.abortHours === o.key"
                      :data-testid="`aar-abort-${o.key}`"
                      @click="setAbortHours(o.key)"
                    >
                      {{ o.label }}
                    </EuButton>
                  </div>
                  <p
                    class="m-0 text-[13px]"
                    :class="d.abortHours ? 'text-ink-soft' : 'text-warn-text'"
                  >
                    {{ abortHint || 'Bitte wählen, wie die Stunden gutgeschrieben werden.' }}
                  </p>
                </template>
              </template>
            </div>
            <div class="flex flex-wrap items-end gap-2.5">
              <EuField label="Beginn">
                <EuInput
                  v-model="d.start"
                  type="time"
                  data-testid="aar-start"
                />
              </EuField>
              <EuField label="Ende">
                <EuInput
                  v-model="d.end"
                  type="time"
                  data-testid="aar-end"
                />
              </EuField>
              <span class="pb-2.5 font-mono text-[13px] text-ink-soft">= {{ fmtHours(credit.duration) }}</span>
            </div>
            <p
              v-if="timeBad"
              class="m-0 text-[13px] text-warn-text"
            >
              Bitte Beginn und Ende als Uhrzeit eintragen.
            </p>
            <template v-if="type !== 'off_duty' && abortRule !== 'none'">
              <EuField
                label="Faktor auf die Missionszeit"
                hint="Standard 1. Für doppelte Missionszeit 2 eintragen (erlaubt: über 0 bis 5)."
              >
                <EuInput
                  v-model="d.factor"
                  inputmode="decimal"
                  class="w-24 font-mono"
                  data-testid="aar-factor"
                />
              </EuField>
              <p
                v-if="!factorValid(d.factor)"
                class="m-0 text-[13px] text-warn-text"
              >
                Faktor ungültig – es wird 1 verwendet.
              </p>
              <p
                v-else-if="factorPending"
                class="m-0 text-[13px] text-warn-text"
                data-testid="aar-factor-approval"
              >
                Ohne „Alle Missionen verwalten“ braucht ein Faktor ≠ 1 eine Genehmigung. Der AAR wird trotzdem veröffentlicht, bis zur Genehmigung zählt Faktor 1.
              </p>
            </template>
            <p
              v-else-if="type === 'off_duty'"
              class="m-0 text-[13px] text-ink-soft"
            >
              Offduty: Es werden keine Zeiten gutgeschrieben, und der Einsatz zählt nicht für den Mittelwert der Missionsdauer. Wer „Offduty-Zeiten werten“ hat, kann das in der Nachbearbeitung freigeben.
            </p>
            <p
              v-if="type === 'training' && abortRule !== 'none'"
              class="m-0 text-[13px] text-ink-soft"
            >
              Ausbildung: Alle Teilnehmer erhalten {{ fmtHours(credit.credit) }} Ausbildungszeit, keine Einsatzzeit. Der Ausbilder{{ f.trainerId ? ` (${nameOf(f.trainerId)})` : '' }} erhält {{ fmtHours(Math.round(credit.credit * f.trainerFactor * 100) / 100) }} (Faktor {{ String(f.trainerFactor).replace('.', ',') }}), auch mit eigenem Slot.
            </p>
            <div
              v-if="type === 'drill' || type === 'training'"
              class="flex flex-col gap-2"
            >
              <span class="text-[13px] text-ink-soft">{{ type === 'drill' ? 'Manöver: zusätzlich Ausbildungszeit je Bereich für alle Teilnehmer.' : 'Zusätzliche Ausbildungszeit in weiteren Bereichen für alle Teilnehmer.' }}</span>
              <span
                v-if="d.extra.length"
                class="flex flex-wrap gap-1.5"
              >
                <EuChip
                  v-for="(q, i) in d.extra"
                  :key="i"
                  variant="gold"
                >
                  {{ fmtHours(q.hours) }} {{ areaName(q.areaId) }}
                  <button
                    type="button"
                    class="cursor-pointer border-0 bg-transparent p-0 text-danger-text"
                    :aria-label="`${areaName(q.areaId)} entfernen`"
                    @click="d.extra.splice(i, 1)"
                  >×</button>
                </EuChip>
              </span>
              <div class="flex flex-wrap items-end gap-2">
                <EuField
                  label="Bereich"
                  size="s"
                >
                  <EuInput
                    v-model="mx.areaId"
                    as="select"
                    size="s"
                    data-testid="aar-mx-area"
                  >
                    <option value="">
                      Bereich …
                    </option>
                    <option
                      v-for="a in f.areas"
                      :key="a.id"
                      :value="a.id"
                    >
                      {{ a.name }}
                    </option>
                  </EuInput>
                </EuField>
                <EuField
                  label="Stunden"
                  size="s"
                >
                  <EuInput
                    v-model="mx.hours"
                    inputmode="decimal"
                    size="s"
                    class="w-20"
                    placeholder="z. B. 1,5"
                    data-testid="aar-mx-hours"
                  />
                </EuField>
                <EuButton
                  size="s"
                  data-testid="aar-mx-add"
                  @click="addMx"
                >
                  + Ausbildungszeit
                </EuButton>
              </div>
              <span
                v-if="mxErr"
                class="text-[12px] text-warn-text"
              >{{ mxErr }}</span>
            </div>
            <p
              v-if="type !== 'off_duty'"
              class="m-0 text-[13px] text-ink-muted"
            >
              Wer die ganze Zeit da war, erhält <strong
                class="text-ink"
                data-testid="aar-credit"
              >{{ fmtHours(credit.credit) }}</strong> {{ creditKind }}, {{ abortRule === 'core_inf' ? `im Bereich ${areaName(f?.end.kiAreaId)} (statt im Slot-Bereich)` : 'im Bereich seines Slots (z. B. Sanitäter → Medizin)' }}. Endet die Mission nach Mitternacht, zählt das Ende zum nächsten Tag.
            </p>
            <div class="flex flex-col gap-1.5">
              <EuLabel>ANTEILIG</EuLabel>
              <ul
                v-if="partial.length"
                class="m-0 flex list-none flex-col gap-1 p-0"
              >
                <li
                  v-for="r in partial"
                  :key="r.memberId"
                  class="flex justify-between gap-2 text-[13px]"
                >
                  <span><strong>{{ nameOf(r.memberId) }}</strong> <span class="font-mono text-[12px] text-ink-muted">{{ r.from || d.start }}–{{ r.to || d.end }}</span></span>
                  <span class="font-mono text-warn-text">{{ fmtHours(rowCredit(r)) }}</span>
                </li>
              </ul>
              <p
                v-else
                class="m-0 text-[13px] text-ink-muted"
              >
                Alle waren die ganze Zeit da. Wer später kam oder früher ging: in der Anwesenheit (2) bei der Person auf „Zeit“.
              </p>
            </div>
          </div>
        </EuCard>

        <p
          v-if="!promoAllowed"
          class="m-0 rounded-md border border-dashed border-line-strong px-4 py-3 text-[13px] text-ink-muted"
        >
          Beförderungen werden nur bei Hauptevents und Manövern ausgesprochen.
        </p>
        <!-- 5 Vorgemerkte Beförderungen (nur diese werden in der Mission ausgesprochen) -->
        <EuCard
          v-if="promoAllowed"
          label="5 · VORGEMERKTE BEFÖRDERUNGEN – BITTE AUSSPRECHEN"
          data-testid="aar-plans"
        >
          <div class="flex flex-col gap-2 p-5">
            <ul
              v-if="plansHere.length"
              class="m-0 flex list-none flex-col gap-2 p-0"
            >
              <li
                v-for="p in plansHere"
                :key="p.id"
                class="flex items-center justify-between gap-2.5"
              >
                <span class="text-[14px]"><strong>{{ nameOf(p.memberId) }}</strong><br><span class="text-[12px] text-ink-muted"><EuGlyph name="arrow-right" /> {{ p.toRank }} · vorgemerkt von {{ p.by || '—' }}</span></span>
                <EuButton
                  v-if="f.canPronounce"
                  size="s"
                  :aria-pressed="d.pronounce.includes(p.id)"
                  @click="togglePron(p.id)"
                >
                  <EuGlyph
                    v-if="d.pronounce.includes(p.id)"
                    name="check"
                    class="mr-1"
                  />{{ d.pronounce.includes(p.id) ? 'Ausgesprochen' : 'Ausgesprochen?' }}
                </EuButton>
                <span
                  v-else
                  class="font-mono text-[10px] text-ink-muted"
                >NUR MIT BERECHTIGUNG</span>
              </li>
            </ul>
            <p
              v-else
              class="m-0 text-[13px] text-ink-dim"
            >
              Für die Anwesenden ist keine Beförderung vorgemerkt. Vormerken geht im Profil (Verwaltung) oder unter 03.3 Beförderungen.
            </p>
            <p
              v-if="plansHere.length"
              class="m-0 text-[12px] text-ink-muted"
            >
              Bereits freigegeben. Sprich die Beförderung in der Mission aus und markiere sie hier – nur markierte werden beim Veröffentlichen eingetragen, die anderen bleiben vorgemerkt.
            </p>
          </div>
        </EuCard>

        <EuButton
          variant="primary"
          size="l"
          :disabled="busy || !f.canPublish"
          data-testid="aar-publish"
          @click="publish"
        >
          AAR veröffentlichen
        </EuButton>
        <span
          v-if="!f.canPublish"
          class="text-[12px] text-warn-text"
          data-testid="aar-publish-later"
        >Veröffentlichen geht nach Missionsende ({{ timeText }}).</span>
        <span class="text-[12px] text-ink-dim">Danach wird die Mission archiviert. Die Einsatzzeit wird jedem Teilnehmer gutgeschrieben, sobald er sein Feedback abgegeben hat.</span>
      </aside>
    </div>
  </div>
</template>
