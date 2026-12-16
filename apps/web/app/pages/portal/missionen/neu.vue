<script setup lang="ts">
/*
 * Mission erstellen (ME-01 bis ME-12), aufgebaut wie die Demo: 1 Eckdaten, 2 Slotliste aus Team-Vorlage und
 * Presets (Modus je Team, Slots bearbeiten, Slotlimits überschreiben), 3 Briefing, 4 Zusammenfassung mit
 * „Mission veröffentlichen“. Mit ?von=<id> wird eine abgelehnte Mission überarbeitet und erneut eingereicht.
 * Neue Missionen werden beim Bearbeiten automatisch als Entwurf gespeichert (?entwurf=<id>), auch beim Verlassen der
 * Seite; die Entwürfe stehen unter „Missionen“ und werden beim Veröffentlichen gelöscht.
 * Mit ?kopie=<id> wird eine bestehende Portal-Mission (z. B. eine alte) als neuer Entwurf übernommen: alles außer
 * Termin, UPs und Anmeldestart; Zeus und Missionsbauer sind wie bei einer neuen Mission man selbst.
 * „0 · Aus dem Kalender“ (WUN-49, auch per ?plan=<id> vom Kalender): ein genehmigter eigener Kalendereintrag füllt die
 * Eckdaten, das Datum ist dann gebunden; ohne Eintrag kommt nur ein Hinweis bei Sperrtag oder Überschneidung.
 */
import type { StoredGroup } from '@eudef/db'
import { approvalIssues, type Briefing, LIMITS_FREE_KEY, checkLimits, DEFAULT_MISSION_SETTINGS, defaultUps, eventTypeLabel, germanDay, limitsAdvisory, missionDates, missionRequiredErrors, pendingState, rekeyGroup, SIDES, toBerlin, unfreezeVehicleArms } from '@eudef/domain'
import { apiError } from '~/utils/format'
import { berlinDay, berlinLocal, berlinTime, detailsBody, emptyDetails } from '~/utils/mission'
import type { DetailsModel } from '~/components/mission/DetailsForm.vue'

definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Mission erstellen · EUDEF', robots: 'noindex' })
const route = useRoute()
const toast = useToast()
const { me } = useAuth()
const myId = computed(() => (me.value && 'member' in me.value ? me.value.member?.id ?? null : null))
const fromId = computed(() => Number(route.query.von) || null)
/* Kopie einer bestehenden Mission als neuer Entwurf; nur beim ersten Laden, danach steht ?entwurf in der Adresse */
const copyId = fromId.value || route.query.entwurf ? null : Number(route.query.kopie) || null

const { data: lists, refresh: refreshLists } = await useFetch('/api/missions/wizard', { key: 'mission-wizard' })
const details = ref<DetailsModel>(emptyDetails())
const teamSetId = ref<number | null>(null)
const groups = ref<StoredGroup[]>([])
const limitsOverridden = ref(false)
/** „Spezialevent ohne Slotlimits“ (limitsFree): schließt das Überschreiben ein, braucht einmal eine Genehmigung */
const limitsFree = ref(false)
/** Feste Inhaber aus der Vorlage übernehmen – standardmäßig an; ohne Haken startet die Mission ohne feste Besetzung */
const useFixed = ref(true)
const fixedCount = computed(() => groups.value.reduce((n, g) => n + g.slots.filter(s => s.fixedMemberId).length, 0))
const briefing = ref<Briefing>({})
const canApprove = computed(() => !!(me.value && 'member' in me.value && me.value.member?.permissions.includes('mission.approve')))
const myPermissions = computed(() => (me.value && 'member' in me.value ? me.value.member?.permissions ?? [] : []))

/* Deaktivierte Vorlagen werden nicht angeboten; nur die eines Entwurfs bzw. einer Überarbeitung bleibt sichtbar */
const offeredSets = computed(() => (lists.value?.teamSets ?? []).filter(t => !t.disabled || t.id === teamSetId.value))
const setSig = ref('')
const setGroups = (id: number | null) => {
  const t = lists.value?.teamSets.find(x => x.id === id)
  return t ? (structuredClone(toRaw(t.groups)) as StoredGroup[]).map(g => ({ ...g, id: undefined, slots: g.slots.map(s => ({ ...s, id: undefined })) })) : []
}
function useSet(id: number | null) {
  teamSetId.value = lists.value?.teamSets.find(x => x.id === id)?.id ?? null
  groups.value = setGroups(id)
  setSig.value = JSON.stringify(groups.value)
  srcAsk.value = null
}
/* Vorlage wechseln: Wer die Teams schon geändert hat, wird gefragt (wie in der Demo) */
const srcAsk = ref<number | null>(null)
const srcAskName = computed(() => {
  const t = lists.value?.teamSets.find(x => x.id === srcAsk.value)
  return t ? `${t.own ? 'Meine: ' : ''}${t.name}` : ''
})
function pickSet(e: Event) {
  const el = e.target as HTMLSelectElement
  const id = Number(el.value) || null
  if (JSON.stringify(groups.value) !== setSig.value) {
    srcAsk.value = id
    el.value = String(teamSetId.value ?? '')
    return
  }
  useSet(id)
}
/* WUN-49 „0 · Aus dem Kalender“: genehmigter eigener Kalendereintrag füllt die Eckdaten, das Datum bleibt daran gebunden */
type OpenPlan = { id: number, day: string, start: string, end: string, type: DetailsModel['type'], title: string, mainZeusId: number | null, builderId: number | null, mapId: number | null, mapName: string, loadoutId: number | null, zeus: string, builder: string }
const planId = ref<number | null>(fromId.value ? null : Number(route.query.plan) || null)
const { data: planData } = await useFetch<{ plans: OpenPlan[] }>('/api/mission-calendar/mine', { key: 'wizard-plans', immediate: !fromId.value, default: () => ({ plans: [] }) })
const openPlans = computed(() => planData.value?.plans ?? [])
const plan = computed(() => openPlans.value.find(p => p.id === planId.value) ?? null)
function applyPlan(p: OpenPlan) {
  details.value = {
    ...details.value,
    type: p.type, title: p.title, date: p.day, start: p.start, end: p.end,
    mapId: p.mapId, mapName: p.mapId ? '' : p.mapName, loadoutId: p.loadoutId ?? details.value.loadoutId,
    zeusIds: p.mainZeusId ? [p.mainZeusId, ...details.value.zeusIds.slice(1).filter(z => z !== p.mainZeusId)] : details.value.zeusIds,
    builderId: p.builderId ?? details.value.builderId,
  }
}
function pickPlan(e: Event) {
  const id = Number((e.target as HTMLSelectElement).value) || null
  planId.value = id
  if (plan.value) applyPlan(plan.value)
}
/* Entwurf fortsetzen (?entwurf=<id>); bei überarbeiteten abgelehnten Missionen gibt es keine Entwürfe */
const draftId = ref<number | null>(fromId.value ? null : Number(route.query.entwurf) || null)
const draftMissing = ref(false)
interface DraftState { details: DetailsModel, teamSetId: number | null, groups: StoredGroup[], limitsOverridden: boolean, limitsFree?: boolean, useFixed: boolean, briefing: Briefing, planId?: number | null }
const draft = draftId.value ? await $fetch(`/api/mission-drafts/${draftId.value}`).catch(() => null) : null
if (draftId.value && !draft) {
  draftId.value = null
  draftMissing.value = true
}
if (draft && lists.value) {
  const d = draft.data as unknown as DraftState
  details.value = { ...emptyDetails(), ...d.details }
  teamSetId.value = d.teamSetId ?? null
  groups.value = d.groups ?? []
  setSig.value = JSON.stringify(setGroups(teamSetId.value))
  limitsOverridden.value = d.limitsOverridden ?? false
  limitsFree.value = d.limitsFree ?? false
  useFixed.value = d.useFixed ?? true
  briefing.value = d.briefing ?? {}
  planId.value = d.planId ?? null
}
else if (lists.value && !fromId.value) {
  useSet(lists.value.teamSets.find(t => t.isStandard)?.id ?? lists.value.teamSets.find(t => !t.disabled)?.id ?? null)
  if (myId.value) details.value.zeusIds = [myId.value]
  details.value.builderId = myId.value
  details.value.loadoutId = lists.value.loadouts[0]?.id ?? null
}
/* Abgelehnte Mission überarbeiten (?von) oder Mission als neuen Entwurf kopieren (?kopie) */
const copySource = ref<{ title: string, eventNo: number | null } | null>(null)
const copyFailed = ref(false)
const sourceId = fromId.value ?? copyId
if (sourceId) {
  const copy = !fromId.value
  const [page, raw] = await Promise.all([
    $fetch(`/api/missions/${sourceId}`).catch(() => null),
    $fetch(`/api/missions/${sourceId}/slots`).catch(() => null),
  ])
  if (copy && !(page && raw)) copyFailed.value = true
  if (page && raw) {
    if (copy) copySource.value = { title: page.title, eventNo: page.eventNo }
    details.value = {
      ...emptyDetails(),
      type: page.type, title: copy ? `${page.title} (Kopie)` : page.title, date: copy ? '' : berlinDay(page.startsAt), start: berlinTime(page.startsAt), end: berlinTime(page.endsAt),
      up1: copy ? '' : berlinLocal(page.ups[0]), up2: copy ? '' : berlinLocal(page.ups[1]), signupOpensAt: copy ? '' : berlinLocal(page.signupOpensAt),
      mapId: page.map.id, mapName: page.map.id ? '' : page.map.name, loadoutId: page.loadout?.id ?? null, modsetVersion: copy ? '' : page.modsetVersion, gameServerId: page.gameServerId, dlcIds: page.dlcs.map(d => d.id),
      ...(copy ? { announceNote: page.announceNote, reminderNote: page.reminderNote, reminder2Note: page.reminder2Note } : {}),
      zeusIds: copy ? (myId.value ? [myId.value] : []) : page.zeus.slice(0, 1).map(z => z.id), builderId: copy ? myId.value : page.builder?.id ?? null,
      training: page.training ? { areaId: page.training.areaId, trainerId: page.training.trainerId, contents: [...page.training.contents], skills: page.training.skills.map(k => ({ ...k })) } : null,
      schedule: page.schedule ? page.schedule.map(s => ({ ...s })) : null,
    }
    teamSetId.value = page.teamSetId
    groups.value = (raw.groups as StoredGroup[]).map(g => ({ ...g, id: undefined, slots: g.slots.map(s => ({ ...s, id: undefined })) }))
    setSig.value = JSON.stringify(groups.value)
    limitsOverridden.value = raw.limitsOverridden
    limitsFree.value = raw.limitsFree
    briefing.value = page.briefing.data
    // WUN-71: die Kopie nimmt wieder den aktuellen Katalog (eingefrorene Bewaffnung der alten Mission fällt weg)
    unfreezeVehicleArms(briefing.value?.blocks)
  }
}

/* Aus dem Kalender gekommen (?plan=<id>): Eckdaten einmal übernehmen (auch über eine Kopie); ein Entwurf hat sie schon */
if (!draft && plan.value) applyPlan(plan.value)
if (planId.value && !plan.value && !draft) planId.value = null
/* Automatisch als Entwurf speichern: 1,5 s nach der letzten Änderung, sofort beim Verlassen der Seite */
const draftState = (): DraftState => ({ details: details.value, teamSetId: teamSetId.value, groups: groups.value, limitsOverridden: limitsOverridden.value, limitsFree: limitsFree.value, useFixed: useFixed.value, briefing: briefing.value, planId: planId.value })
let savedSig = JSON.stringify(draftState())
const draftSaving = ref(false)
const draftSavedAt = ref<Date | null>(draft ? new Date(draft.updatedAt) : null)
const draftError = ref('')
let draftTimer: ReturnType<typeof setTimeout> | null = null
let draftRun: Promise<void> | null = null
let published = false
async function saveDraft() {
  if (draftTimer) clearTimeout(draftTimer)
  draftTimer = null
  if (fromId.value || published) return
  if (draftRun) await draftRun
  const sig = JSON.stringify(draftState())
  if (sig === savedSig) return
  draftSaving.value = true
  draftRun = (async () => {
    try {
      const data = JSON.parse(sig) as DraftState
      const r = draftId.value
        ? await $fetch(`/api/mission-drafts/${draftId.value}`, { method: 'PUT', body: { data } })
        : await $fetch('/api/mission-drafts', { method: 'POST', body: { data } })
      savedSig = sig
      draftError.value = ''
      draftSavedAt.value = new Date(r.updatedAt)
      if (!draftId.value) {
        draftId.value = r.id
        if (route.path === '/portal/missionen/neu') {
          const { kopie: _, ...query } = route.query
          await navigateTo({ query: { ...query, entwurf: String(r.id) } }, { replace: true })
        }
      }
    }
    catch (e) {
      draftError.value = apiError(e).message
    }
    finally {
      draftSaving.value = false
      draftRun = null
    }
  })()
  await draftRun
}
if (!fromId.value) {
  watch([details, teamSetId, groups, limitsOverridden, limitsFree, useFixed, briefing], () => {
    if (draftTimer) clearTimeout(draftTimer)
    draftTimer = setTimeout(saveDraft, 1500)
  }, { deep: true })
  onBeforeRouteLeave(() => {
    void saveDraft()
  })
  /* Tab schließen oder neu laden: letzte Änderung per keepalive hinterherschicken */
  const flush = () => {
    if (published || !draftTimer) return
    const sig = JSON.stringify(draftState())
    if (sig === savedSig) return
    const body = JSON.stringify({ data: JSON.parse(sig) })
    void fetch(draftId.value ? `/api/mission-drafts/${draftId.value}` : '/api/mission-drafts', { method: draftId.value ? 'PUT' : 'POST', body, headers: { 'content-type': 'application/json' }, keepalive: true, credentials: 'same-origin' })
  }
  onMounted(() => {
    window.addEventListener('pagehide', flush)
    // Was die Formulare beim Aufbau selbst setzen, ist noch keine Änderung: bloßes Öffnen legt keinen Entwurf an
    void nextTick(() => {
      // Kopie einer Mission: gleich als Entwurf anlegen, damit sie unter „Meine Entwürfe“ steht
      if (copySource.value && !draftId.value) {
        savedSig = ''
        void saveDraft()
        return
      }
      if (!draftTimer) return
      clearTimeout(draftTimer)
      draftTimer = null
      if (!draftId.value) savedSig = JSON.stringify(draftState())
    })
  })
  onBeforeUnmount(() => window.removeEventListener('pagehide', flush))
}
const draftTime = computed(() => (draftSavedAt.value ? new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit' }).format(draftSavedAt.value) : ''))
const discardAsk = ref(false)
async function discardDraft() {
  if (draftTimer) clearTimeout(draftTimer)
  draftTimer = null
  published = true
  if (draftRun) await draftRun
  if (draftId.value) await $fetch(`/api/mission-drafts/${draftId.value}`, { method: 'DELETE' }).catch(() => null)
  toast.add({ title: 'Entwurf gelöscht.', color: 'success' })
  await navigateTo('/portal/missionen')
}

/*
 * Briefing-Anlagen schon beim Erstellen (WUN-45), z. B. Aufklärungsbilder: Sie hängen am eigenen Entwurf (beim ersten
 * Hochladen wird er angelegt) und gehen beim Veröffentlichen an die Mission. Beim Überarbeiten (?von) gibt es die
 * Mission schon, dort gelten ihre Anlagen direkt.
 */
type Attachment = { id: number, ref?: number, title: string, url: string, mime?: string, bytes?: number }
const attachments = ref<Attachment[]>([])
async function loadAttachments() {
  if (fromId.value) {
    const page = await $fetch(`/api/missions/${fromId.value}`).catch(() => null)
    attachments.value = page?.briefing.attachments ?? []
  }
  else if (draftId.value) attachments.value = await $fetch<Attachment[]>(`/api/mission-drafts/${draftId.value}/attachments`).catch(() => [])
  else attachments.value = []
}
await loadAttachments()
async function attachmentsApi(): Promise<string | null> {
  if (fromId.value) return `/api/missions/${fromId.value}/attachments`
  if (!draftId.value) {
    savedSig = ''
    await saveDraft()
  }
  if (!draftId.value) {
    toast.add({ title: draftError.value || 'Entwurf konnte nicht angelegt werden.', color: 'error' })
    return null
  }
  return `/api/mission-drafts/${draftId.value}/attachments`
}

/* Eigenes Missionsbild (WUN-44): wie die Anlagen am Entwurf, beim Überarbeiten direkt an der Mission */
const cover = ref<string | null>(null)
if (fromId.value) {
  const page = await $fetch(`/api/missions/${fromId.value}`).catch(() => null)
  cover.value = page?.hasCover ? page.map.image : null
}
else cover.value = draft?.cover ?? null
const coverMap = computed(() => {
  const m = lists.value?.maps.find(x => x.id === details.value.mapId)
  return { name: mapName.value, biome: m?.biome ?? null, image: m?.image ?? null }
})
async function coverApi(): Promise<string | null> {
  if (fromId.value) return `/api/missions/${fromId.value}/cover`
  const base = await attachmentsApi()
  return base ? base.replace(/\/attachments$/, '/cover') : null
}

/* Slotliste */
const openGroup = ref<number | null>(null)
function addGroup(e: Event) {
  const el = e.target as HTMLSelectElement
  const v = el.value
  el.value = ''
  const p = lists.value?.presets.find(x => String(x.id) === v)
  if (!p) return
  const g = structuredClone(toRaw(p)) as StoredGroup
  const used = new Set(groups.value.map(x => x.key))
  let key = g.key
  for (let n = 2; used.has(key); n++) key = `${g.key}${n}`
  // Bezüge der Bedingungen auf Slots des eigenen Teams ziehen mit, wenn der Schlüssel wechselt
  groups.value.push(rekeyGroup({ ...g, id: undefined, slots: g.slots.map(s => ({ ...s, id: undefined })) }, key))
}
const roleName = (id: number) => lists.value?.roles.find(r => r.id === id)?.name ?? '?'
const active = computed(() => groups.value.filter(g => g.mode !== 'off'))
const slotCount = computed(() => ({ on: active.value.filter(g => g.mode === 'on').reduce((n, g) => n + g.slots.length, 0), demand: active.value.filter(g => g.mode === 'on_demand').reduce((n, g) => n + g.slots.length, 0) }))
/** Offduty (WUN-41): Begrenzungen nur als Hinweis, ohne Sperre und ohne Genehmigung */
const advisory = computed(() => limitsAdvisory(details.value.type))
const warnings = computed(() => (lists.value && (advisory.value || !limitsOverridden.value) ? checkLimits(active.value, lists.value.limits, roleName) : []))
const issues = computed(() => {
  if (!lists.value) return []
  const ref = lists.value.teamSets.find(t => t.id === teamSetId.value)?.groups ?? null
  return pendingState(approvalIssues(active.value, limitsOverridden.value, ref, {
    limits: lists.value.limits,
    roleName,
    areaName: id => lists.value?.areas.find(a => a.id === id)?.code ?? '–',
    stdArea: id => lists.value?.roles.find(r => r.id === id)?.areaId ?? 0,
  }, limitsFree.value, advisory.value), canApprove.value && limitsFree.value ? [LIMITS_FREE_KEY] : null).fresh
})
const MODES = [{ v: 'on', l: 'Aktiv' }, { v: 'on_demand', l: 'Bei Bedarf' }, { v: 'off', l: 'Aus' }] as const

/* Zusammenfassung */
const errors = computed(() => [
  ...missionRequiredErrors({ title: details.value.title, map: details.value.mapId ? 'x' : details.value.mapName, date: details.value.date, end: details.value.end }),
  ...(details.value.zeusIds.length ? [] : ['Hauptzeus fehlt.']),
  ...(!advisory.value && warnings.value.some(w => w.max) ? ['Begrenzung überschritten. Zum Überschreiten oben „Slotlimits überschreiten“ anhaken, dann geht die Mission zur Genehmigung.'] : []),
])
const busy = ref(false)
/** Kommentar für die Genehmigung (nur wenn die Slotliste eine braucht) */
const approvalNote = ref('')
async function publish() {
  busy.value = true
  if (draftTimer) clearTimeout(draftTimer)
  draftTimer = null
  if (draftRun) await draftRun
  try {
    const r = await $fetch('/api/missions', {
      method: 'POST',
      body: { ...detailsBody(details.value), missionId: fromId.value, teamSetId: teamSetId.value, groups: groups.value, limitsOverridden: limitsOverridden.value, limitsFree: limitsFree.value, useFixedHolders: useFixed.value, briefing: briefing.value, draftId: draftId.value, planId: fromId.value ? null : planId.value, approvalNote: issues.value.length ? approvalNote.value : '' },
    })
    published = true
    toast.add({ title: r.pending ? 'Eingereicht – wartet auf Genehmigung.' : 'Mission veröffentlicht.', color: 'success' })
    await navigateTo(`/portal/missionen/${r.id}`)
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = false
  }
}
const mapName = computed(() => lists.value?.maps.find(m => m.id === details.value.mapId)?.name ?? details.value.mapName)

/* Ohne Kalendereintrag: Hinweis bei Sperrtag oder Überschneidung im Kalender (WUN-49; blockiert das Anlegen nicht) */
const slotProblems = ref<string[]>([])
let slotTimer: ReturnType<typeof setTimeout> | null = null
watch(() => [planId.value, details.value.date, details.value.start, details.value.end] as const, ([pid, date, start, end]) => {
  if (slotTimer) clearTimeout(slotTimer)
  slotProblems.value = []
  if (import.meta.server || pid || fromId.value || !date || !start || !end) return
  slotTimer = setTimeout(async () => {
    const r = await $fetch<{ problems: string[] }>('/api/mission-calendar/check', { query: { day: date, start, end } }).catch(() => null)
    slotProblems.value = r?.problems ?? []
  }, 600)
}, { immediate: true })
const fmtPlanDay = (d: string) => germanDay(d)
const dayText = computed(() => (details.value.date ? new Intl.DateTimeFormat('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${details.value.date}T12:00:00Z`)) : '—'))
/** Mit Ausbildung kommt Schritt 2 dazu, die übrigen rücken eins weiter (wie in der Demo) */
const step = (n: number) => (details.value.type === 'training' && n >= 2 ? n + 1 : n)
/** UP-Zeitpunkt für die Zusammenfassung: eigener Wert oder Standard relativ zum Beginn (Missions-Einstellungen) */
const upText = (n: 0 | 1) => {
  if (!details.value.date) return '—'
  const v = (n === 0 ? details.value.up1 : details.value.up2)
  const dayFmt = new Intl.DateTimeFormat('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit', timeZone: 'UTC' })
  if (v) return `${dayFmt.format(new Date(`${v.slice(0, 10)}T12:00:00Z`))} · ${v.slice(11, 16)}`
  const start = missionDates({ date: details.value.date, start: details.value.start || '19:00', end: details.value.end || '23:00' })?.startsAt
  if (!start) return '—'
  const up = defaultUps(start, lists.value?.upDefaults ?? DEFAULT_MISSION_SETTINGS)[n === 0 ? 'up1' : 'up2']
  const b = toBerlin(up)
  const pad = (x: number) => String(x).padStart(2, '0')
  return `${dayFmt.format(new Date(Date.UTC(b.year, b.month - 1, b.day, 12)))} · ${pad(b.hour)}:${pad(b.minute)}`
}
const briefTeams = computed(() => active.value.filter(g => g.kind !== 'fuehrung').map(g => ({ key: g.key, name: g.name.split(' ·')[0]! })))
</script>

<template>
  <PortalPage
    :title="fromId ? 'Mission überarbeiten' : 'Mission erstellen'"
    crumb="Missionen / Neu"
  >
    <EuButton
      to="/portal/missionen"
      variant="ghost"
      size="s"
      class="mb-4"
    >
      <EuGlyph name="arrow-left" /> Alle Missionen
    </EuButton>
    <EuNotice
      v-if="draftMissing"
      variant="warn"
      class="mb-5"
      data-testid="draft-missing"
    >
      Diesen Entwurf gibt es nicht mehr (veröffentlicht oder gelöscht). Du startest eine neue Mission.
    </EuNotice>
    <EuNotice
      v-if="copySource"
      variant="info"
      class="mb-5"
      data-testid="copy-notice"
    >
      Kopie von {{ copySource.eventNo ? `#${copySource.eventNo} ` : '' }}„{{ copySource.title }}“: Slotliste, Briefing und Eckdaten sind übernommen, als Entwurf gespeichert. Leg noch Datum, UPs und Anmeldestart fest.
    </EuNotice>
    <EuNotice
      v-if="copyFailed"
      variant="warn"
      class="mb-5"
      data-testid="copy-missing"
    >
      Diese Mission lässt sich nicht kopieren (gelöscht oder für dich nicht sichtbar). Du startest eine neue Mission.
    </EuNotice>
    <EuNotice
      v-if="lists?.aarBlock"
      variant="danger"
      class="mb-5"
      data-testid="wizard-aar-block"
    >
      Dein AAR zu „{{ lists.aarBlock.title }}“ ist überfällig. Neue Missionen kannst du erst anlegen, wenn er veröffentlicht ist.
      <NuxtLink
        :to="`/portal/missionen/${lists.aarBlock.id}?tab=aar`"
        class="font-semibold text-danger-text"
      >AAR schreiben <EuGlyph name="arrow-right" /></NuxtLink>
    </EuNotice>
    <div
      v-if="lists"
      class="grid grid-cols-[minmax(0,1fr)_340px] items-start gap-5 max-lg:grid-cols-1"
    >
      <div class="flex flex-col gap-5">
        <EuCard
          v-if="!fromId"
          data-testid="wizard-plan"
        >
          <template #head>
            <EuLabel>0 · AUS DEM KALENDER</EuLabel>
            <EuChip
              size="s"
              :variant="plan ? 'free' : 'dim'"
            >
              {{ plan ? 'Übernommen' : 'Optional' }}
            </EuChip>
          </template>
          <div class="flex flex-col gap-3 p-5">
            <EuField
              label="Kalendereintrag"
              hint="Deine genehmigten Einträge (Hauptzeus, Bauer oder von dir angelegt), aus denen noch keine Mission entstanden ist."
            >
              <EuInput
                as="select"
                :value="planId ?? ''"
                data-testid="wizard-plan-select"
                @change="pickPlan"
              >
                <option value="">
                  Ohne Kalendereintrag
                </option>
                <option
                  v-for="p in openPlans"
                  :key="p.id"
                  :value="p.id"
                >
                  {{ fmtPlanDay(p.day) }} {{ p.start }}–{{ p.end }} · {{ p.title }}{{ p.zeus ? ` · ${p.zeus}` : '' }}
                </option>
              </EuInput>
            </EuField>
            <EuNotice
              v-if="plan"
              variant="info"
              data-testid="wizard-plan-taken"
            >
              Übernommen: <b>{{ plan.title }}</b> · {{ fmtPlanDay(plan.day) }} {{ plan.start }}–{{ plan.end }}. Das Datum ist an den
              Kalender gebunden; ändern geht nur dort (Verschieben oder Tauschen). Nach dem Veröffentlichen zeigt der Kalender die Mission.
            </EuNotice>
            <EuNotice
              v-else-if="slotProblems.length"
              variant="warn"
              data-testid="wizard-plan-problems"
            >
              Kalender: {{ slotProblems.join(' ') }} Du kannst die Mission trotzdem anlegen; sprich dich besser vorher mit der Vorplanung ab.
            </EuNotice>
            <p
              v-else
              class="m-0 text-[12.5px] text-ink-muted"
            >
              Ohne Kalendereintrag erscheint die Mission trotzdem im
              <NuxtLink
                to="/portal/kalender"
                class="text-accent-text"
              >Kalender</NuxtLink>.
              Ist die Zeit dort schon belegt, siehst du hier einen Hinweis.
            </p>
          </div>
        </EuCard>
        <EuCard label="1 · ECKDATEN">
          <div class="p-5">
            <MissionDetailsForm
              v-model="details"
              :lists="lists"
              :permissions="myPermissions"
              :lock-date="!!plan"
            />
            <div class="mt-5 border-t border-line pt-5">
              <MissionCoverField
                :image="cover"
                :map="coverMap"
                :api="coverApi"
                @changed="(x: string | null) => cover = x"
              />
            </div>
          </div>
        </EuCard>

        <EuCard
          v-if="details.type === 'training' && details.training"
          label="2 · AUSBILDUNG"
          class="border-t-[3px] border-t-rule-text"
        >
          <div class="p-5">
            <MissionTrainingFields
              v-model="details.training"
              :lists="lists"
            />
          </div>
        </EuCard>

        <EuCard>
          <template #head>
            <EuLabel>{{ step(2) }} · SLOTLISTE (AUS DEN SLOTVORLAGEN)</EuLabel>
          </template>
          <template #aside>
            <span class="font-mono text-[12px] text-ink-muted">{{ slotCount.on }} aktiv · {{ slotCount.demand }} bei Bedarf</span>
          </template>
          <div class="flex flex-col gap-3 p-5">
            <EuField label="Team-Vorlage">
              <div class="flex items-center gap-3">
                <EuInput
                  as="select"
                  :value="teamSetId ?? ''"
                  class="w-80"
                  data-testid="teamset"
                  @change="pickSet"
                >
                  <option
                    v-for="t in offeredSets"
                    :key="t.id"
                    :value="t.id"
                  >
                    {{ t.own ? 'Meine: ' : '' }}{{ t.name }}{{ t.isStandard ? ' (Vorschlag)' : '' }}{{ t.disabled ? ' (deaktiviert)' : '' }}
                  </option>
                </EuInput>
                <span class="text-[12px] text-ink-muted">Bereiche werden gegen diese Vorlage geprüft.</span>
              </div>
            </EuField>
            <div
              v-if="srcAsk !== null"
              role="alertdialog"
              aria-label="Team-Vorlage wechseln"
              class="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-sm border border-gold-line bg-warn-soft px-3 py-2.5"
            >
              <span class="flex-[1_1_260px] text-[13px] text-ink">
                Die Teams werden durch „{{ srcAskName }}“ ersetzt – deine Änderungen an den Teams gehen verloren.
              </span>
              <EuButton
                size="s"
                variant="primary"
                @click="useSet(srcAsk)"
              >
                Ersetzen
              </EuButton>
              <EuButton
                size="s"
                @click="srcAsk = null"
              >
                Abbrechen
              </EuButton>
            </div>
            <MissionSlotSettings
              v-model:fixed="useFixed"
              v-model:overridden="limitsOverridden"
              v-model:free="limitsFree"
              show-fixed
              :fixed-count="fixedCount"
              :can-approve="canApprove"
              :advisory="advisory"
            />
            <EuNotice
              v-for="(w, n) in warnings"
              :key="n"
              :variant="advisory ? 'info' : w.max ? 'danger' : 'warn'"
            >
              <EuGlyph
                v-if="w.max && !advisory"
                name="x"
              /><template v-else>
                !
              </template> {{ w.text }}<template v-if="advisory">
                · Offduty: nur zur Info, keine Genehmigung nötig.
              </template><template v-else-if="w.max">
                · Mehr Slots? Oben „Slotlimits überschreiten“ anhaken, die Mission geht dann zur Genehmigung.
              </template>
            </EuNotice>
            <div
              v-for="(g, gi) in groups"
              :key="gi"
              class="border-b border-line pb-3.5 last-of-type:border-b-0"
              data-testid="wizard-team"
            >
              <div class="flex flex-wrap items-start gap-3">
                <div class="flex flex-col gap-2">
                  <EuInput
                    v-model="g.name"
                    class="w-64 font-display text-[16px] font-bold uppercase"
                    aria-label="Teamname"
                  />
                  <div class="flex items-center gap-2.5">
                    <EuInput
                      v-model="g.side"
                      as="select"
                      size="s"
                      class="w-32"
                      aria-label="Seite"
                    >
                      <option
                        v-for="sd in SIDES"
                        :key="sd.value"
                        :value="sd.value"
                      >
                        {{ sd.label }}
                      </option>
                    </EuInput>
                    <span class="font-mono text-[11px] text-ink-muted">{{ g.slots.length }} Slots</span>
                  </div>
                </div>
                <span class="ml-auto flex flex-wrap gap-1.5 self-center">
                  <EuButton
                    v-for="mo in MODES"
                    :key="mo.v"
                    size="s"
                    :variant="g.mode !== mo.v ? 'secondary' : mo.v === 'on' ? 'primary' : mo.v === 'on_demand' ? 'warn' : 'secondary'"
                    :class="g.mode === mo.v && mo.v === 'off' ? 'border-line-strong bg-surface-300' : ''"
                    :data-active="g.mode === mo.v || undefined"
                    @click="g.mode = mo.v"
                  >{{ mo.l }}</EuButton>
                  <EuButton
                    size="s"
                    :aria-pressed="openGroup === gi"
                    @click="openGroup = openGroup === gi ? null : gi"
                  >Slots bearbeiten</EuButton>
                </span>
              </div>
              <p class="m-0 mt-1.5 text-[12px] text-ink-muted">
                {{ g.slots.map(s => roleName(s.roleId)).join(', ') || 'Noch keine Slots' }}
              </p>
              <MissionSlotListEditor
                v-if="openGroup === gi"
                v-model="groups"
                :lists="lists"
                :limits-overridden="limitsOverridden"
                :only="gi"
                :presets="lists.presets"
                :can-own="lists.canOwn"
                :hide-fixed="!useFixed"
                class="mt-3"
                @preset-saved="refreshLists()"
              />
            </div>
            <EuInput
              value=""
              as="select"
              size="s"
              class="w-72"
              aria-label="Team hinzufügen"
              @change="addGroup"
            >
              <option value="">
                + Team hinzufügen …
              </option>
              <option
                v-for="p in lists.presets.filter(x => x.kind !== 'trupp')"
                :key="p.id"
                :value="String(p.id)"
              >
                {{ p.own ? 'Eigenes Preset' : 'Preset' }}: {{ p.name }} ({{ p.slots.length }} Slots)
              </option>
            </EuInput>
            <p class="m-0 text-[12px] text-ink-muted">
              Teamnamen, Slots und Rollen frei anpassbar; wer welchen Slot belegen darf, regeln die Slotfreigaben der Mitglieder.
            </p>
          </div>
        </EuCard>

        <EuCard :label="`${step(3)} · BRIEFING / OPORD – KANN BIS ZU DEN UPS ERGÄNZT WERDEN`">
          <div class="p-5">
            <MissionBriefing
              :mission-id="0"
              :can-edit="true"
              draft
              :data="briefing"
              :vars="[{ title: 'Mission', items: [{ name: 'Mission', value: details.title }, { name: 'Typ', value: eventTypeLabel(details.type) }, { name: 'Karte', value: mapName }, { name: 'Datum', value: dayText }, { name: 'Beginn', value: details.start }, { name: 'Ende', value: details.end }] }]"
              :open="{ manual: [], pending: [] }"
              :nets="[]"
              :teams="briefTeams"
              :updated-at="null"
              :attachments="attachments"
              :attachments-api="attachmentsApi"
              :event-type="details.type"
              @update="(b: Briefing) => briefing = b"
              @saved="loadAttachments"
            />
          </div>
        </EuCard>
      </div>

      <aside class="sticky top-4">
        <EuCard :label="`${step(4)} · ZUSAMMENFASSUNG`">
          <div class="flex flex-col gap-3 p-5 text-[13px]">
            <dl class="m-0 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
              <dt class="text-ink-muted">
                Mission
              </dt><dd class="m-0">
                {{ details.title || '—' }}
              </dd>
              <dt class="text-ink-muted">
                Termin
              </dt><dd class="m-0">
                {{ dayText }} · {{ details.start }}–{{ details.end }}
              </dd>
              <dt class="text-ink-muted">
                1st UP
              </dt><dd class="m-0 font-mono">
                {{ upText(0) }}
              </dd>
              <dt class="text-ink-muted">
                2nd UP
              </dt><dd class="m-0 font-mono">
                {{ upText(1) }}
              </dd>
              <dt class="text-ink-muted">
                Slots
              </dt><dd class="m-0">
                {{ slotCount.on }} aktiv · {{ slotCount.demand }} bei Bedarf
              </dd>
              <template v-if="attachments.length">
                <dt class="text-ink-muted">
                  Anlagen
                </dt><dd class="m-0">
                  {{ attachments.length }} {{ attachments.length === 1 ? 'Bild' : 'Bilder' }}
                </dd>
              </template>
            </dl>
            <EuNotice
              v-if="issues.length"
              variant="warn"
              title="Braucht Genehmigung"
            >
              {{ issues.map(i => i.text).join(' · ') }}
            </EuNotice>
            <EuField
              v-if="issues.length"
              label="Kommentar für die Genehmigung"
              optional
              hint="Warum brauchst du die Abweichung? Sehen alle, die genehmigen dürfen."
            >
              <EuInput
                v-model="approvalNote"
                as="textarea"
                rows="2"
                maxlength="1000"
                data-testid="mission-approval-note"
              />
            </EuField>
            <EuButton
              variant="primary"
              :disabled="busy || errors.length > 0"
              data-testid="mission-publish"
              @click="publish"
            >
              {{ issues.length ? 'Zur Genehmigung einreichen' : 'Mission veröffentlichen' }}
            </EuButton>
            <p
              v-if="errors.length"
              class="m-0 text-[12px] text-danger-text"
            >
              {{ errors.join(' ') }}
            </p>
            <div
              v-if="!fromId"
              class="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-line pt-3 text-[12px]"
              data-testid="draft-status"
            >
              <span
                v-if="draftError"
                class="text-danger-text"
              >Entwurf nicht gespeichert: {{ draftError }}</span>
              <span
                v-else-if="draftSaving"
                class="text-ink-muted"
              >Entwurf wird gespeichert …</span>
              <span
                v-else-if="draftId"
                class="text-ink-soft"
              ><EuGlyph name="check" /> Entwurf gespeichert{{ draftTime ? ` · ${draftTime}` : '' }}</span>
              <span
                v-else
                class="text-ink-muted"
              >Wird beim Bearbeiten automatisch als Entwurf gespeichert.</span>
              <template v-if="draftId">
                <EuButton
                  v-if="!discardAsk"
                  size="s"
                  variant="ghost"
                  class="ml-auto"
                  data-testid="draft-discard"
                  @click="discardAsk = true"
                >
                  Entwurf löschen
                </EuButton>
                <span
                  v-else
                  class="ml-auto flex gap-1.5"
                >
                  <EuButton
                    size="s"
                    variant="danger"
                    data-testid="draft-discard-confirm"
                    @click="discardDraft"
                  >Löschen</EuButton>
                  <EuButton
                    size="s"
                    @click="discardAsk = false"
                  >Abbrechen</EuButton>
                </span>
              </template>
            </div>
            <p class="m-0 text-[12px] text-ink-muted">
              Pflicht (*) sind Titel, Typ, Datum, Beginn, Ende, Karte und Hauptzeus, bei Ausbildungen auch der Bereich. Nach dem Veröffentlichen ist die Anmeldung offen; der Hauptzeus ist automatisch geslottet, feste Inhaber nur mit „Feste Slots verwenden“.
            </p>
          </div>
        </EuCard>
      </aside>
    </div>
  </PortalPage>
</template>
