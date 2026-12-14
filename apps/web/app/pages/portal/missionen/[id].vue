<script setup lang="ts">
/*
 * Einsatzseite (02 › Mission, MI-05 ff.), Aufbau „Volle Breite“: Kopf mit Kartenmotiv, Eckdaten, Aktionen und
 * Reitern (Slots & Anmeldung, Briefing / OPORD, After Action Report), darunter auf allen Reitern dieselbe
 * Statusleiste (Slot, Teilnahme, Kommentar, Modset, nächster Termin). Teilnehmer und Protokolle als Schublade.
 */
import { BUDDY_TEAMS, EVENT_TYPES } from '@eudef/domain'
import { apiError, fmtWhen } from '~/utils/format'
import { berlinDay, berlinLocal, berlinTime, detailsBody } from '~/utils/mission'
import type { DetailsModel } from '~/components/mission/DetailsForm.vue'
import type { GroupRadioLabels } from '~/components/mission/GroupCard.vue'

definePageMeta({ layout: 'portal' })
const route = useRoute()
const id = computed(() => Number(route.params.id))
const { me } = useAuth()
const myPermissions = computed(() => (me.value && 'member' in me.value ? me.value.member?.permissions ?? [] : []))
const toast = useToast()
const { data: m, refresh, error } = await useFetch(() => `/api/missions/${id.value}`, { key: `mission-${id.value}` })
useSeoMeta({ title: () => `${m.value?.title ?? 'Mission'} · EUDEF`, robots: 'noindex' })

const ALL_TABS = [
  { key: 'slots', label: 'Slots & Anmeldung', num: '01' },
  { key: 'brief', label: 'Briefing / OPORD', num: '02' },
  { key: 'aar', label: 'After Action Report', num: '03' },
  { key: 'bilder', label: 'Bilder', num: '04' },
  { key: 'bingo', label: 'Bingo', num: '05' },
] as const
type TabKey = (typeof ALL_TABS)[number]['key']
/* „04 Bilder“ (Einsatz-Galerie) ab Missionsbeginn, nicht bei Absage; „05 Bingo“ nur mit eingeschaltetem Modul,
 * Bingo im Konto an und „Ja“ oder Slot (server/lib/bingo.ts) */
const galleryTab = computed(() => !!m.value && ['published', 'ended'].includes(m.value.status) && (m.value.running || m.value.over))
// Feature-Schalter (07): Galerie und Bingo lassen sich je Stufe ausblenden
const galleryOn = useFeature('missions.gallery')
const bingoOn = useFeature('missions.bingo')
const TABS = computed(() => ALL_TABS.filter(t => (t.key !== 'bilder' || (galleryTab.value && galleryOn.value)) && (t.key !== 'bingo' || (!!m.value?.bingo && bingoOn.value))))
const tabOf = (q: unknown): TabKey => (ALL_TABS.some(t => t.key === q) ? q as TabKey : 'slots')
const tab = ref<TabKey>(tabOf(route.query.tab))
// Links wie „Alle Bilder →“ im Einsatzbericht wechseln den Reiter auf derselben Seite
watch(() => route.query.tab, q => (tab.value = tabOf(q)))
watch(TABS, list => !list.some(t => t.key === tab.value) && (tab.value = 'slots'), { immediate: true })
/* Schublade rechts (Teilnehmer / Protokolle) und Aktionen-Menü im Kopf; Esc und Klick daneben schließen */
const drawer = ref<'' | 'people' | 'log' | 'help'>('')
const actionsOpen = ref(false)
const actionsEl = ref<HTMLElement | null>(null)
function onDocClick(e: MouseEvent) {
  if (actionsOpen.value && actionsEl.value && !actionsEl.value.contains(e.target as Node)) actionsOpen.value = false
}
function onKey(e: KeyboardEvent) {
  if (e.key !== 'Escape') return
  actionsOpen.value = false
  drawer.value = ''
}
onMounted(() => {
  document.addEventListener('click', onDocClick)
  document.addEventListener('keydown', onKey)
})
onBeforeUnmount(() => {
  document.removeEventListener('click', onDocClick)
  document.removeEventListener('keydown', onKey)
})

const busy = ref(false)
async function call(path: string, body: Record<string, unknown>, ok?: string): Promise<boolean> {
  busy.value = true
  try {
    await $fetch(`/api/missions/${id.value}/${path}`, { method: 'POST', body })
    if (ok) toast.add({ title: ok, color: 'success' })
    await refresh()
    return true
  }
  catch (e) {
    const err = apiError(e)
    toast.add({ title: err.message, color: 'error' })
    return false
  }
  finally {
    busy.value = false
  }
}

/* Kopf */
const dateText = computed(() => (m.value ? new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(m.value.startsAt)).replace(',', '') : ''))
const facts = computed(() => {
  const x = m.value
  if (!x) return []
  return [
    ['Datum', dateText.value],
    ['Uhrzeit', `${berlinTime(x.startsAt)}–${berlinTime(x.endsAt)} Uhr${x.plannedEndsAt ? ` (geplant bis ${berlinTime(x.plannedEndsAt)})` : ''}`],
    ...(x.abort ? [['Abgebrochen', [x.abort.reason, x.abort.hoursLabel && `Stunden: ${x.abort.hoursLabel}`].filter(Boolean).join(' · ') || 'ohne Grund']] : []),
    ['Karte', x.map.name || '–'],
    ['Zeus', x.zeus.map(z => z.callsign).join(', ') || '–'],
    ['Missionsbauer', x.builder?.callsign ?? '–'],
    ['Loadout', x.loadout?.name ?? '–'],
    ['Modset', x.modsetVersion || 'aktuelle Version'],
    ...(x.gameServer ? [['Server', x.gameServer.connect || x.status !== 'published' ? x.gameServer.name : `${x.gameServer.name} · Zugang ab ${berlinTime(x.gameServer.openFrom)} Uhr`]] : []),
    ...(x.dlcs.length ? [['DLC', x.dlcs.map(d => d.name).join(', ')]] : []),
    ...(x.training ? [['Ausbildung', `${x.training.area} · Ausbilder ${x.training.trainer || x.zeus[0]?.callsign || '–'}`]] : []),
    ...(x.training?.contents.length ? [['Inhalte', x.training.contents.join(' · ')]] : []),
    ...(x.training?.skills.length ? [['Skilltree', x.training.skills.map(k => k.name || k.skillId).join(' · ')]] : []),
  ] as [string, string][]
})
const STATUS_LABEL: Record<string, string> = { yes: 'Ja', later: 'Später', no: 'Nein', reserve: 'Reserve', leave: 'Urlaub' }
const myStatus = computed(() => (m.value?.me.signup ? STATUS_LABEL[m.value.me.signup]! : 'Offen'))
/* Nächster Termin in der Statusleiste: 1st UP, 2nd UP oder Beginn, je nachdem was als Nächstes kommt */
const nextDate = computed(() => {
  const x = m.value
  if (!x || x.status === 'ended' || x.status === 'cancelled') return null
  const now = Date.now()
  const next = ([['1st UP', x.ups[0]], ['2nd UP', x.ups[1]], ['Beginn', x.startsAt]] as const)
    .find(([, at]) => at && new Date(at).getTime() > now)
  return next ? { label: next[0], when: fmtWhen(next[1]!) } : null
})
/* Seltene Aktionen im Menü „Aktionen ▾“ (Server offen und Überarbeiten bleiben sichtbar) */
const actions = computed(() => {
  const x = m.value
  if (!x) return []
  const list: { key: string, label: string, testid: string, icon?: 'check' | 'pencil', to?: string, danger?: boolean }[] = []
  if (x.status === 'published') {
    list.push({ key: 'guest', label: 'Gastansicht öffnen', testid: 'guest-view', to: `/einsatz/${x.id}` })
    list.push({ key: 'copy', label: guestCopied.value ? 'Link kopiert' : 'Link für Gäste kopieren', icon: guestCopied.value ? 'check' : undefined, testid: 'guest-link-copy' })
  }
  if (x.perms.copyDraft) list.push({ key: 'draft', label: 'Als Entwurf kopieren', testid: 'mission-copy-draft', to: `/portal/missionen/neu?kopie=${x.id}` })
  if (x.perms.editDetails && !details.value) list.push({ key: 'edit', label: 'Event-Details bearbeiten', icon: 'pencil', testid: 'details-edit' })
  if (x.perms.end && !ending.value) list.push({ key: 'end', label: '■ Mission beenden', testid: 'mission-end' })
  if (x.perms.deleteEvent && !deleting.value) list.push({ key: 'delete', label: 'Event löschen', testid: 'mission-delete', danger: true })
  return list
})
async function runAction(key: string, e: MouseEvent) {
  if (key === 'guest') {
    e.preventDefault()
    actionsOpen.value = false
    await navigateTo(`/einsatz/${m.value!.id}`)
    return
  }
  if (key === 'draft') {
    e.preventDefault()
    actionsOpen.value = false
    await navigateTo(`/portal/missionen/neu?kopie=${m.value!.id}`)
    return
  }
  if (key === 'copy') {
    await copyGuestLink()
    return
  }
  actionsOpen.value = false
  if (key === 'edit') await openDetails()
  else if (key === 'end') ending.value = true
  else if (key === 'delete') deleting.value = true
}

/* Event-Details bearbeiten */
const details = ref<DetailsModel | null>(null)
const deleting = ref(false)
const { data: lists, execute: loadLists } = useFetch('/api/missions/wizard', { key: 'mission-wizard', immediate: false })
async function openDetails() {
  const x = m.value
  if (!x) return
  if (!lists.value) await loadLists()
  details.value = {
    type: x.type,
    title: x.title,
    date: berlinDay(x.startsAt),
    start: berlinTime(x.startsAt),
    end: berlinTime(x.endsAt),
    up1: berlinLocal(x.ups[0]),
    up2: berlinLocal(x.ups[1]),
    signupOpensAt: berlinLocal(x.signupOpensAt),
    mapId: x.map.id,
    mapName: x.map.id ? '' : x.map.name,
    loadoutId: x.loadout?.id ?? null,
    modsetVersion: x.modsetVersion,
    gameServerId: x.gameServerId,
    announceNote: x.announceNote ?? '',
    reminderNote: x.reminderNote ?? '',
    reminder2Note: x.reminder2Note ?? '',
    dlcIds: x.dlcs.map(d => d.id),
    zeusIds: x.zeus.map(z => z.id),
    builderId: x.builder?.id ?? null,
    training: x.training ? { areaId: x.training.areaId, trainerId: x.training.trainerId, contents: [...x.training.contents], skills: x.training.skills.map(k => ({ ...k })) } : null,
    schedule: x.schedule ? x.schedule.map(s => ({ ...s })) : null,
  }
}
/* Gastansicht (/einsatz/<id>): Link zum Teilen, z. B. auf Discord */
const guestCopied = ref(false)
async function copyGuestLink() {
  if (!m.value) return
  try {
    await navigator.clipboard.writeText(new URL(`/einsatz/${m.value.id}`, window.location.origin).toString())
    guestCopied.value = true
    setTimeout(() => (guestCopied.value = false), 2000)
  }
  catch {
    toast.add({ title: 'Kopieren ging nicht. Der Link ist /einsatz/' + m.value.id, color: 'error' })
  }
}
async function saveDetails() {
  if (!details.value) return
  if (await call('details', detailsBody(details.value), 'Event-Details gespeichert.')) details.value = null
}

/* Mission beenden: früher fertig, fertig (auch überzogen) oder abgebrochen, danach direkt zum AAR */
const ending = ref(false)
/* Aus der Missionsuhr (Überziehung): Formular öffnen und hinscrollen */
async function openEnd() {
  ending.value = true
  await nextTick()
  document.querySelector('[data-testid="end-form"]')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}
async function ended() {
  ending.value = false
  await refresh()
  tab.value = 'aar'
  await refreshNuxtData(`aar-${id.value}`)
}

/* Genehmigung */
const rejectReason = ref('')
async function approve() {
  await call('approve', {}, 'Genehmigt.')
}
async function reject() {
  if (!rejectReason.value.trim()) return toast.add({ title: 'Bitte begründe die Ablehnung.', color: 'error' })
  if (await call('reject', { reason: rejectReason.value }, 'Abgelehnt.')) rejectReason.value = ''
}
/* Kommentar des Zeus zur Genehmigung: nachträglich setzen oder ändern */
const noteDraft = ref<string | null>(null)
async function saveNote() {
  if (noteDraft.value === null) return
  if (await call('approval-note', { note: noteDraft.value }, noteDraft.value.trim() ? 'Kommentar gespeichert.' : 'Kommentar entfernt.')) noteDraft.value = null
}

/* Teilnahme */
const comment = ref('')
watch(() => m.value?.me.comment, v => (comment.value = v ?? ''), { immediate: true })
const dlcAsk = ref<null | 'yes' | 'random'>(null)
async function setStatus(status: 'yes' | 'later' | 'no', dlcConfirmed = false) {
  const x = m.value!
  if (status === 'yes' && x.me.missingDlcs.length && !dlcConfirmed) {
    dlcAsk.value = 'yes'
    return
  }
  const ok = await call('signup', { status, comment: comment.value, dlcConfirmed })
  // Wie in der Demo: Absage ohne Grund geht, zählt aber als unentschuldigt
  if (ok && status === 'no' && x.me.drillLiable && !comment.value.trim()) {
    toast.add({ title: 'Abgesagt ohne Grund – das Fehlen gilt als unentschuldigt. Trag einen Grund im Kommentar nach, um dich abzumelden.', color: 'warning' })
  }
}
async function saveComment() {
  const x = m.value
  if (!x?.me.signup || x.me.signup === 'reserve' || x.me.signup === 'leave' || comment.value === x.me.comment) return
  await call('signup', { status: x.me.signup, comment: comment.value, dlcConfirmed: true })
}
async function randomSlot(dlcConfirmed = false) {
  if (m.value?.me.missingDlcs.length && !dlcConfirmed) {
    dlcAsk.value = 'random'
    return
  }
  await call('slot', { action: 'random', dlcConfirmed })
}
async function dlcYes() {
  const then = dlcAsk.value
  dlcAsk.value = null
  if (then === 'random') await randomSlot(true)
  else await setStatus('yes', true)
}
const statusOff = (s: string) => !!m.value && (m.value.approval.pending || (m.value.me.signup === 'reserve' && s !== 'no'))
const canRandom = computed(() => !!m.value && m.value.gate.ok && !m.value.me.slotKey && m.value.me.signup !== 'no' && m.value.me.signup !== 'reserve')
/* Zweite Zeile der Statusleiste nur, wenn es Hinweise gibt */
const statusNotes = computed(() => {
  const x = m.value
  if (!x) return false
  return !!(x.me.slotHolder || x.me.hours || dlcAsk.value || x.type === 'drill' || x.me.absence || x.me.displaced || x.me.rotation.length || gateText.value || canRandom.value)
})

/* Überschriften der Anleitung (Texte im Template) */
const HELP_TITLES = ['Slotfreigabe', 'Wann ein Slot fest ist', 'Ohne Freigabe eintragen', '„Ja“ ohne Slot', 'Gesperrte Slots', 'Feste Slots'] as const

/* AAR veröffentlicht: im Reiter bleiben, dort erscheint jetzt der Einsatzbericht */
async function aarPublished() {
  await refresh()
}

/* Teilnehmerübersicht */
const counts = computed(() => {
  const p = m.value?.participants ?? []
  return (['yes', 'later', 'reserve', 'no', 'leave'] as const).map(st => ({ st, label: STATUS_LABEL[st]!, names: p.filter(x => x.status === st).map(x => x.callsign) }))
})
/* Filter der Tabelle wie in der Demo: nur Rückmeldungen oder alle Mitglieder (dann auch ohne Rückmeldung) */
const tFilter = ref<'resp' | 'all'>('resp')
const tableRows = computed(() => {
  const p = m.value?.participants ?? []
  if (tFilter.value === 'resp') return p
  const open = (m.value?.noResponseList ?? []).map(x => ({ id: x.id, callsign: x.callsign, status: 'open' as const, comment: '', slot: '', absence: null, noReason: false }))
  return [...p, ...open]
})
/* Teilnahme anderer ändern (nur Leitung der Mission): Ja, Später, Nein oder Anmeldung entfernen */
type PartStatus = 'yes' | 'later' | 'no' | 'remove'
const PART_OPTIONS: { key: PartStatus, label: string }[] = [
  { key: 'yes', label: 'Ja' },
  { key: 'later', label: 'Später' },
  { key: 'no', label: 'Nein' },
  { key: 'remove', label: 'Entfernen' },
]
const editFor = ref<number | null>(null)
const editStatus = ref<PartStatus>('no')
const editWhy = ref('')
function startEdit(p: { id: number, status: string, comment: string }) {
  editFor.value = p.id
  editStatus.value = p.status === 'yes' || p.status === 'later' ? 'no' : 'yes'
  editWhy.value = p.status === 'no' ? p.comment : ''
}
async function saveEdit(memberId: number) {
  const msg = editStatus.value === 'remove' ? 'Anmeldung entfernt.' : 'Teilnahme geändert.'
  if (await call('participation', { memberId, status: editStatus.value, comment: editStatus.value === 'remove' ? '' : editWhy.value }, msg)) {
    if (editStatus.value === 'no' && m.value?.type === 'drill' && !editWhy.value.trim()) {
      toast.add({ title: 'Ohne Grund gilt das Fehlen als unentschuldigt.', color: 'warning' })
    }
    editFor.value = null
    editWhy.value = ''
  }
}

/* Slotliste */
const zeusMode = ref(false)
const editor = ref<{ dirty: boolean } | null>(null)
function toggleZeus() {
  if (zeusMode.value && editor.value?.dirty) {
    toast.add({ title: 'Erst speichern oder verwerfen.', color: 'warning' })
    return
  }
  zeusMode.value = !zeusMode.value
}
const view = ref<'tiles' | 'list'>('tiles')
watch(() => m.value?.me.slotView, v => (view.value = v ?? 'tiles'), { immediate: true })
async function setView(v: 'tiles' | 'list') {
  view.value = v
  await $fetch('/api/account/settings', { method: 'PATCH', body: { slotView: v } }).catch(() => {})
}

/* Live-Aktualisierung: Slots, Anmeldungen, Status und Briefing laden nach, sobald jemand etwas an dieser Mission ändert,
 * dazu kurz nach Beginn und Ende (Reiter „Bilder“, Slot-Sperre, „Mission beenden“). Pause, solange hier etwas offen ist
 * oder gespeichert wird; im Zeus-Modus nur ohne ungespeicherte Änderungen (dann auch die Slotliste des Editors). */
useLiveRefresh(
  () => [`mission:${id.value}`],
  async () => {
    await refresh()
    if (zeusMode.value) await refreshNuxtData(`slots-${id.value}`)
  },
  {
    paused: () => busy.value || !!details.value || ending.value || deleting.value || !!dlcAsk.value || !!editor.value?.dirty,
    fallbackMs: 120_000,
    at: () => (m.value ? [m.value.startsAt, m.value.endsAt, m.value.autoCloseAt] : []),
  },
)
const rows = computed(() => {
  const g = m.value?.groups ?? []
  return [
    { key: 'lead', label: 'Führung & Leitung', cls: 'grid-cols-[repeat(auto-fill,minmax(320px,1fr))]', groups: g.filter(x => x.category === 'lead') },
    { key: 'inf', label: 'Infanterie', cls: 'grid-cols-[repeat(auto-fit,minmax(340px,1fr))]', groups: g.filter(x => x.category === 'inf') },
    { key: 'sup', label: 'Unterstützung & Fahrzeuge · bei Bedarf', cls: 'grid-cols-[repeat(auto-fill,minmax(280px,1fr))]', groups: g.filter(x => x.category === 'sup') },
  ].filter(r => r.groups.length)
})
const occupants = computed(() => Object.fromEntries((m.value?.groups ?? []).flatMap(g => g.slots.filter(s => s.occupant).map(s => [s.key, { id: s.occupant!.id, callsign: s.occupant!.callsign, fest: !!s.holder?.fest, zeusConfirmable: s.zeusConfirmable, guest: s.guest }]))))
/* Aufträge an Teileinheiten im Briefing: wie die Demo nur die Infanterie */
/* Funkkreise an der Slotliste (Variante A): Frequenz je Team und Trupp, Longrange-Netz der Führer */
const radioByGroup = computed(() => {
  const r = m.value?.briefing.radio
  const out: Record<string, GroupRadioLabels> = {}
  if (!r) return out
  const net = (key: string) => r.nets.find(n => n.key === key)
  const anyLr = r.nets.some(n => n.kind === 'lr' && n.display)
  for (const t of r.teams) {
    const lr = t.lr ? net(`lr:${t.lr}`) : undefined
    const squads: Record<string, string> = {}
    for (const n of r.nets) {
      const [kind, g, q] = n.key.split(':')
      if (kind === 'squad' && g === t.key && q && n.display) squads[q] = n.display
    }
    out[t.key] = {
      zeus: t.zeus && anyLr,
      team: net(`team:${t.key}`)?.display ?? '',
      lr: lr?.display ? { name: lr.name, display: lr.display } : null,
      squads,
    }
  }
  return out
})
const briefTeams = computed(() => (m.value?.groups ?? []).filter(g => g.mode !== 'off' && g.category === 'inf').map(g => ({ key: g.key, name: g.short })))
const closed = computed(() => m.value?.status === 'ended' || m.value?.status === 'cancelled')
const gateText = computed(() => {
  const g = m.value?.gate
  // Nach dem Einsatz gibt es nichts mehr zu slotten (der Server meldet dann „pending“)
  if (!g || g.ok || closed.value) return ''
  if (g.why === 'pending') return 'Die Mission wartet auf Genehmigung – Anmeldung und Slotten sind gesperrt.'
  if (g.why === 'open' && g.until) return `Slotten ab ${fmtWhen(g.until)}.`
  return g.text || 'Slotten ist gerade nicht möglich.'
})
const typeColor = computed(() => EVENT_TYPES.find(t => t.key === m.value?.type)?.color ?? '#7C8595')
</script>

<template>
  <PortalPage
    title="Einsatzseite"
    :crumb="m ? `Missionen / ${m.title}` : 'Missionen / Einsatzseite'"
  >
    <!--
      Aufbau (Variante 3 „Volle Breite“): Kopf mit Kartenmotiv, Eckdaten, Aktionen und Reitern; darunter eine mitlaufende
      Statusleiste mit Slot, Teilnahme, Kommentar, Modset und dem nächsten Termin. Teilnehmer und Protokolle öffnen sich als
      Schublade von rechts. Die Slotliste selbst ist unverändert und nutzt die volle Breite.
    -->
    <template v-if="error || !m">
      <EuButton
        to="/portal/missionen"
        variant="ghost"
        size="s"
        class="mb-4"
      >
        <EuGlyph name="arrow-left" /> Alle Missionen
      </EuButton>
      <EuNotice variant="danger">
        Diese Mission gibt es nicht oder du kannst sie nicht sehen.
      </EuNotice>
    </template>
    <div
      v-else
      class="flex min-w-0 flex-col gap-4"
      data-testid="mission-layout"
    >
      <EuButton
        to="/portal/missionen"
        variant="ghost"
        size="s"
        class="self-start"
      >
        <EuGlyph name="arrow-left" /> Alle Missionen
      </EuButton>
      <!-- Kopf -->
      <section
        class="relative rounded-md border border-line bg-surface-200"
        data-testid="mission-head"
      >
        <div
          class="absolute inset-0 overflow-hidden rounded-md"
          aria-hidden="true"
        >
          <EuMapArt
            :name="m.map.name"
            :biome="m.map.biome"
            :image="m.map.image"
            :width="1400"
            :height="320"
            class="h-full"
          />
          <div class="absolute inset-0 bg-[linear-gradient(90deg,rgba(15,17,21,0.97)_0%,rgba(15,17,21,0.88)_45%,rgba(15,17,21,0.45)_100%)]" />
        </div>
        <div
          class="relative rounded-md border-b-[3px]"
          :style="{ borderBottomColor: typeColor }"
        >
          <div class="flex flex-wrap items-start gap-x-6 gap-y-3 px-6 pt-5 max-sm:px-4">
            <div class="flex min-w-0 flex-[999_1_480px] flex-col gap-2">
              <div class="flex flex-wrap items-center gap-2">
                <EuTypeChip :type="m.type" />
                <EuChip
                  v-if="m.dlcs.length"
                  variant="pending"
                >
                  DLC benötigt: {{ m.dlcs.map(d => d.name).join(', ') }}
                </EuChip>
                <EuChip
                  v-if="m.over && !m.operationId && m.status === 'published'"
                  variant="pending"
                >
                  AAR ausstehend
                </EuChip>
                <EuChip v-else-if="m.status === 'published' && !m.running && !m.over && m.gate.ok">
                  Anmeldung offen
                </EuChip>
                <EuChip
                  v-else-if="m.approval.pending"
                  variant="pending"
                >
                  Genehmigung ausstehend
                </EuChip>
                <EuChip v-if="m.running">
                  Läuft
                </EuChip>
                <EuChip
                  v-if="m.abort"
                  variant="danger"
                  data-testid="chip-aborted"
                >
                  Abgebrochen
                </EuChip>
                <EuChip
                  v-else-if="m.plannedEndsAt && new Date(m.endsAt) < new Date(m.plannedEndsAt)"
                  data-testid="chip-ended-early"
                >
                  Vorzeitig beendet
                </EuChip>
                <EuChip
                  v-else-if="m.plannedEndsAt && new Date(m.endsAt) > new Date(m.plannedEndsAt)"
                  data-testid="chip-overtime"
                >
                  Überzogen
                </EuChip>
                <EuChip
                  v-if="m.status === 'rejected'"
                  variant="danger"
                >
                  Abgelehnt
                </EuChip>
                <span
                  v-if="m.eventNo"
                  class="font-mono text-[13px] text-ink-soft"
                >#{{ m.eventNo }}</span>
              </div>
              <h2
                class="m-0 font-display text-[36px] font-bold uppercase leading-tight max-sm:text-[28px]"
                data-testid="mission-heading"
              >
                {{ m.title }}
              </h2>
              <dl class="m-0 flex flex-wrap gap-x-6 gap-y-1.5">
                <div
                  v-for="[k, v] in facts"
                  :key="k"
                  class="flex min-w-0 items-baseline gap-2"
                >
                  <EuLabel as="dt">
                    {{ k.toUpperCase() }}
                  </EuLabel>
                  <dd class="m-0 text-[14px] text-ink-soft">
                    {{ v }}
                  </dd>
                </div>
              </dl>
            </div>
            <div class="flex flex-wrap items-start gap-2">
              <MissionClock
                v-if="m.running"
                :ends-at="m.endsAt"
                :auto-close-at="m.autoCloseAt"
                :can-end="m.perms.end && !ending"
                @end="openEnd"
              />
              <EuButton
                v-if="m.perms.resubmit"
                variant="primary"
                :to="`/portal/missionen/neu?von=${m.id}`"
              >
                Überarbeiten & erneut einreichen
              </EuButton>
              <MissionServerOpen
                v-if="m.perms.serverOpen && m.status === 'published'"
                :mission-id="m.id"
              />
              <div
                v-if="actions.length"
                ref="actionsEl"
                class="relative"
              >
                <EuButton
                  :aria-expanded="actionsOpen"
                  aria-haspopup="menu"
                  data-testid="mission-actions"
                  class="bg-bg/70"
                  @click="actionsOpen = !actionsOpen"
                >
                  Aktionen <EuGlyph name="chevron-down" />
                </EuButton>
                <div
                  v-if="actionsOpen"
                  role="menu"
                  class="absolute right-0 top-[calc(100%+6px)] z-30 flex min-w-64 flex-col rounded-md border border-line-control bg-surface-200 p-1.5 shadow-[0_8px_24px_rgba(0,0,0,0.45)]"
                >
                  <component
                    :is="a.to ? 'a' : 'button'"
                    v-for="a in actions"
                    :key="a.key"
                    role="menuitem"
                    :type="a.to ? undefined : 'button'"
                    :href="a.to"
                    :data-testid="a.testid"
                    class="cursor-pointer rounded-sm border-0 bg-transparent px-3 py-2.5 text-left text-[14px] no-underline hover:bg-surface-300"
                    :class="a.danger ? 'text-danger-text' : 'text-ink'"
                    @click="runAction(a.key, $event)"
                  >
                    <EuGlyph
                      v-if="a.icon"
                      :name="a.icon"
                      class="mr-1"
                    />{{ a.label }}
                  </component>
                </div>
              </div>
            </div>
          </div>
          <EuTabs
            v-model="tab"
            :items="TABS"
            label="Bereiche der Mission"
            testid-prefix="tab-"
            class="mt-4 border-b-0 px-3"
          />
        </div>
      </section>

      <!-- Statusleiste: alles Persönliche an einer Stelle, auf allen Reitern gleich -->
      <section
        class="z-20 rounded-md border border-line bg-surface-100 px-4 py-3 shadow-[0_6px_18px_rgba(0,0,0,0.35)] lg:sticky lg:top-2"
        aria-label="Deine Teilnahme"
        data-testid="mission-status-bar"
      >
        <div class="flex flex-wrap items-center gap-x-5 gap-y-3">
          <div class="flex min-w-0 flex-col">
            <EuLabel>DEIN SLOT</EuLabel>
            <span class="flex flex-wrap items-center gap-2">
              <strong
                class="text-[15px]"
                data-testid="my-slot"
              >{{ m.me.slotLabel || 'noch kein Slot gewählt' }}</strong>
              <EuChip
                v-if="m.me.slotHolder"
                size="s"
                :variant="m.me.slotHolder.fest ? 'ok' : 'gold'"
              >
                {{ m.me.slotHolder.chip }}
              </EuChip>
            </span>
          </div>
          <div class="flex items-center gap-2">
            <!-- Nach dem Einsatz keine Knöpfe mehr, nur die letzte Rückmeldung -->
            <div
              v-if="!closed"
              class="flex gap-1.5"
              role="group"
              aria-label="Deine Teilnahme"
            >
              <EuButton
                v-for="s in (['yes', 'later', 'no'] as const)"
                :key="s"
                size="s"
                :aria-pressed="m.me.signup === s"
                :disabled="busy || statusOff(s) || m.status !== 'published'"
                :data-testid="`signup-${s}`"
                @click="setStatus(s)"
              >
                {{ STATUS_LABEL[s] }}
              </EuButton>
            </div>
            <EuStatusChip
              v-if="closed || m.me.signup === 'reserve' || m.me.signup === 'leave'"
              :status="myStatus"
              size="s"
            />
          </div>
          <EuInput
            v-model="comment"
            size="s"
            class="min-w-0 flex-[1_1_220px]"
            :placeholder="m.me.drillLiable ? 'Kommentar – bei „Nein“ der Grund (sonst unentschuldigt)' : 'Kommentar, z. B. komme 20 Min. später'"
            :aria-label="m.me.drillLiable ? 'Kommentar (bei „Nein“ der Grund der Abmeldung)' : 'Kommentar (optional)'"
            data-testid="signup-comment"
            @change="saveComment"
          />
          <EuButton
            v-if="m.status !== 'ended' && m.status !== 'cancelled'"
            variant="primary"
            size="s"
            :to="m.modsetVersion ? `/portal/modset?version=${encodeURIComponent(m.modsetVersion)}` : '/portal/modset'"
            data-testid="mission-modset"
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            ><path d="M12 3v12M7 10l5 5 5-5M4 20h16" /></svg>
            Modset{{ m.modsetVersion ? ` ${m.modsetVersion}` : '' }}
          </EuButton>
          <span
            v-if="nextDate"
            class="font-mono text-[12px] text-ink-muted"
            data-testid="mission-next"
          >Nächstes: <span class="text-accent-text">{{ nextDate.label }}</span> {{ nextDate.when }}</span>
          <span class="ml-auto flex flex-wrap gap-2">
            <EuButton
              size="s"
              :aria-expanded="drawer === 'people'"
              data-testid="open-participants"
              @click="drawer = drawer === 'people' ? '' : 'people'"
            >
              Teilnehmer · {{ counts[0]!.names.length }} Ja
            </EuButton>
            <EuButton
              size="s"
              variant="ghost"
              :aria-expanded="drawer === 'log'"
              data-testid="open-log"
              @click="drawer = drawer === 'log' ? '' : 'log'"
            >
              Protokoll
            </EuButton>
          </span>
        </div>
        <MissionGameServer
          v-if="m.gameServer && m.status === 'published'"
          :server="m.gameServer"
        />
        <!-- Zweite Zeile nur, wenn es etwas zu sagen gibt -->
        <div
          v-if="statusNotes"
          class="mt-3 flex flex-col gap-2 border-t border-line pt-3"
        >
          <p
            v-if="m.me.slotHolder || m.me.hours"
            class="m-0 text-[12px] text-ink-muted"
          >
            <template v-if="m.me.slotHolder">
              {{ m.me.slotHolder.info }} (deine Freigabe: {{ m.me.myUnlockText }})
            </template>
            <template v-if="m.me.slotHolder && m.me.hours">
              ·
            </template>
            <template v-if="m.me.hours">
              Erwartete Zeit: {{ m.me.hours }}
            </template>
          </p>
          <EuNotice
            v-if="dlcAsk"
            variant="info"
          >
            Diese Mission setzt {{ m.me.missingDlcs.map(d => d.name).join(' & ') }} voraus. Stelle sicher, dass du es besitzt.
            <span class="mt-2 flex gap-2">
              <EuButton
                size="s"
                variant="primary"
                @click="dlcYes"
              >Ja, vorhanden</EuButton>
              <EuButton
                size="s"
                @click="dlcAsk = null"
              >Nein</EuButton>
            </span>
          </EuNotice>
          <EuNotice
            v-if="m.type === 'drill'"
            :variant="m.me.drillLiable ? 'warn' : 'plain'"
          >
            {{ m.me.drillLiable ? 'Manöver sind Pflicht. Wer nicht kommt und sich nicht mit Grund abmeldet, fehlt unentschuldigt.' : 'Für dich ist das Manöver freiwillig.' }}
          </EuNotice>
          <EuNotice
            v-if="m.me.absence"
            :variant="m.me.absence.status === 'approved' ? 'info' : m.me.absence.status === 'rejected' ? 'danger' : 'warn'"
          >
            {{ m.me.absence.status === 'approved' ? 'Abmeldung bestätigt.' : m.me.absence.status === 'rejected' ? `Abmeldung abgelehnt${m.me.absence.decisionReason ? `: „${m.me.absence.decisionReason}“` : ''} – dein Fehlen gilt als unentschuldigt. Änderst du den Grund, wird neu geprüft.` : 'Deine Abmeldung wartet auf Bestätigung.' }}
          </EuNotice>
          <EuNotice
            v-if="m.me.displaced"
            variant="warn"
          >
            {{ m.me.displaced.zeus ? `Zeus ${m.me.displaced.by} hat dich von ${m.me.displaced.slot} umgeteilt.` : `${m.me.displaced.by} hat dich auf ${m.me.displaced.slot} übernommen (mit Freigabe).` }} Bitte neu slotten.
          </EuNotice>
          <EuNotice
            v-if="gateText"
            variant="plain"
          >
            {{ gateText }}
          </EuNotice>
          <EuNotice
            v-for="t in m.me.rotation"
            :key="t"
            variant="warn"
            data-testid="rotation-note"
          >
            {{ t }}
          </EuNotice>
          <div
            v-if="canRandom"
            class="flex flex-wrap items-center gap-3"
          >
            <EuButton
              size="s"
              variant="accent"
              :disabled="busy"
              data-testid="random-slot"
              @click="randomSlot()"
            >
              Zufälligen Slot mit Freigabe nehmen
            </EuButton>
            <span class="text-[12px] text-ink-muted">Mit „Ja“ ohne Slot wirst du vor Missionsbeginn automatisch auf einen Slot gesetzt, für den du eine Freigabe hast.</span>
          </div>
        </div>
      </section>

      <MissionEndForm
        v-if="ending && m.perms.end"
        :mission-id="m.id"
        :planned-end="berlinTime(m.endsAt)"
        :overtime="new Date(m.endsAt).getTime() <= Date.now()"
        :options="m.endOptions"
        @close="ending = false"
        @ended="ended"
      />

      <EventDeleteBox
        v-if="m.perms.deleteEvent && deleting"
        :impact-url="`/api/missions/${m.id}/event/impact`"
        :delete-url="`/api/missions/${m.id}/event`"
        immediate
        @cancel="deleting = false"
      />

      <!-- Event-Details bearbeiten wie in der Demo: Karte mit Akzentrand unter dem Kopf -->
      <section
        v-if="details && lists"
        class="rounded-md border border-accent bg-surface-200 p-6"
        aria-labelledby="details-edit-title"
      >
        <div class="mb-4 flex flex-wrap items-baseline justify-between gap-3">
          <h2
            id="details-edit-title"
            class="m-0 font-display text-[22px] font-bold uppercase"
          >
            Event-Details bearbeiten
          </h2>
          <span class="font-mono text-[11px] tracking-[0.04em] text-ink-muted">Ein neues Datum verschiebt die Briefing-Termine (UP) automatisch mit.</span>
        </div>
        <MissionDetailsForm
          v-model="details"
          :lists="lists"
          variant="edit"
          :permissions="myPermissions"
        />
        <div class="mt-5 border-t border-line pt-5">
          <MissionCoverField
            :image="m.hasCover ? m.map.image : null"
            :map="{ name: m.map.name, biome: m.map.biome, image: lists.maps.find(x => x.id === m!.map.id)?.image ?? null }"
            :api="async () => `/api/missions/${m!.id}/cover`"
            @changed="refresh()"
          />
        </div>
        <div class="mt-5 flex justify-end gap-2">
          <EuButton @click="details = null">
            Abbrechen
          </EuButton>
          <EuButton
            variant="primary"
            :disabled="busy"
            data-testid="details-save"
            @click="saveDetails"
          >
            Speichern
          </EuButton>
        </div>
      </section>

      <!-- Genehmigung -->
      <EuCard
        v-if="m.approval.pending || m.status === 'rejected'"
        class="border-warn"
        data-testid="approval"
      >
        <div class="flex flex-col gap-3 p-5 text-[14px]">
          <EuLabel class="text-warn-text">
            {{ m.status === 'rejected' ? 'ABGELEHNT' : 'GENEHMIGUNG AUSSTEHEND' }}
          </EuLabel>
          <p class="m-0">
            <template v-if="m.status === 'rejected'">
              Abgelehnt von {{ m.approval.rejection?.by }}: „{{ m.approval.rejection?.reason }}“. Der Ersteller kann die Mission überarbeiten und erneut einreichen.
            </template>
            <template v-else-if="!m.approval.neverApproved">
              Nach der letzten Genehmigung sind neue genehmigungspflichtige Punkte dazugekommen. Anmeldung und Slotten sind gesperrt, bis sie genehmigt sind.
            </template>
            <template v-else>
              Die Slotliste missachtet Begrenzungen oder ändert den Bereich von Slots. Anmeldung und Slotten öffnen, sobald die Mission genehmigt ist.
            </template>
          </p>
          <p class="m-0 text-[13px] text-ink-muted">
            Erstellt von {{ m.createdBy || '—' }}<template v-if="m.changedBy && m.changedBy !== m.createdBy">
              · zuletzt geändert von {{ m.changedBy }}
            </template>
          </p>
          <ul class="m-0 flex flex-col gap-1 pl-0">
            <li
              v-for="(i, n) in m.approval.issues"
              :key="n"
              class="flex list-none gap-2"
              :class="i.fresh ? '' : 'text-ink-muted'"
            >
              <span class="font-mono text-warn-text">{{ i.kind === 'area' ? '~' : '!' }}</span>{{ i.text }}<template v-if="i.fresh && !m.approval.neverApproved">
                (neu)
              </template>
            </li>
          </ul>
          <div
            v-if="m.status !== 'rejected' && (m.approval.note || m.perms.manage)"
            class="flex flex-col gap-2 rounded-md border border-line bg-bg px-3 py-2"
            data-testid="approval-note"
          >
            <template v-if="noteDraft === null">
              <p
                v-if="m.approval.note"
                class="m-0 whitespace-pre-wrap"
              >
                <span class="text-ink-muted">Kommentar von {{ m.approval.note.by || '—' }}:</span> „{{ m.approval.note.text }}“
              </p>
              <p
                v-else
                class="m-0 text-[13px] text-ink-muted"
              >
                Noch kein Kommentar zur Genehmigung.
              </p>
              <EuButton
                v-if="m.perms.manage"
                size="s"
                variant="ghost"
                class="self-start"
                data-testid="approval-note-edit"
                @click="noteDraft = m.approval.note?.text ?? ''"
              >
                {{ m.approval.note ? 'Kommentar ändern' : 'Kommentar hinzufügen' }}
              </EuButton>
            </template>
            <template v-else>
              <EuField label="Kommentar für die Genehmigung">
                <EuInput
                  v-model="noteDraft"
                  as="textarea"
                  rows="2"
                  maxlength="1000"
                  placeholder="Warum brauchst du die Abweichung?"
                />
              </EuField>
              <div class="flex gap-2">
                <EuButton
                  size="s"
                  variant="primary"
                  :disabled="busy"
                  data-testid="approval-note-save"
                  @click="saveNote"
                >
                  Speichern
                </EuButton>
                <EuButton
                  size="s"
                  @click="noteDraft = null"
                >
                  Abbrechen
                </EuButton>
              </div>
            </template>
          </div>
          <template v-if="m.perms.approve && m.status !== 'rejected'">
            <EuInput
              v-model="rejectReason"
              placeholder="Begründung (Pflicht beim Ablehnen)"
              aria-label="Begründung"
            />
            <div class="flex gap-2">
              <EuButton
                variant="primary"
                :disabled="busy"
                data-testid="approve"
                @click="approve"
              >
                Genehmigen
              </EuButton>
              <EuButton
                variant="danger"
                :disabled="busy"
                data-testid="reject"
                @click="reject"
              >
                Ablehnen
              </EuButton>
            </div>
          </template>
          <p
            v-else-if="m.status !== 'rejected'"
            class="m-0 text-[13px] text-ink-muted"
          >
            Genehmigen dürfen Mitglieder mit „Abweichende Slotlisten genehmigen“.
          </p>
        </div>
      </EuCard>
      <EuNotice
        v-else-if="m.approval.rejection && (m.perms.manage || m.perms.approve)"
        variant="danger"
      >
        Letzte Änderung am {{ fmtWhen(m.approval.rejection.at) }} von {{ m.approval.rejection.by }} abgelehnt: „{{ m.approval.rejection.reason }}“.
      </EuNotice>

      <template v-if="tab === 'slots'">
        <div class="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div class="flex flex-wrap items-center gap-3">
            <h2 class="m-0 font-display text-[28px] font-bold uppercase">
              Slotliste
            </h2>
            <span class="rounded-xs border border-line-strong px-2 py-1 font-mono text-[11px] tracking-[0.08em] text-ink-soft">UP-STAND: {{ m.upLabel }}</span>
            <!-- Anleitung jederzeit abrufbar, ohne Platz in der Seite zu belegen -->
            <button
              type="button"
              class="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-line-strong bg-transparent py-1 pl-1 pr-2.5 text-[12px] text-ink-soft hover:border-accent hover:text-ink"
              :aria-expanded="drawer === 'help'"
              data-testid="slot-help-open"
              @click="drawer = 'help'"
            >
              <span
                class="flex size-5 items-center justify-center rounded-full bg-surface-300 font-mono text-[11px] font-medium text-accent-text"
                aria-hidden="true"
              >?</span>
              Anleitung
            </button>
            <EuButton
              v-if="m.perms.manage && m.status !== 'rejected'"
              size="s"
              :variant="zeusMode ? 'primary' : 'accent'"
              :aria-pressed="zeusMode"
              data-testid="zeus-toggle"
              @click="toggleZeus"
            >
              {{ zeusMode ? 'Zeus-Modus beenden' : 'Zeus-Modus: Slots bearbeiten' }}
            </EuButton>
          </div>
          <div class="flex gap-5 font-mono text-[13px] text-ink-soft">
            <span><strong class="text-accent-text">{{ m.stats.filled }}</strong> geslottet</span>
            <span><strong class="text-accent-text">{{ m.stats.fest }}</strong> fest</span>
            <span><strong class="text-ink">{{ m.stats.free }}</strong> offen</span>
            <span><strong class="text-ink-muted">{{ m.stats.locked }}</strong> gesperrt</span>
          </div>
        </div>
        <EuProgress
          :percent="m.stats.pct"
          class="mb-4"
        />

        <p
          v-if="!zeusMode && m.limitsOverridden && m.perms.manage"
          class="mb-4 rounded-md border border-danger-text bg-danger-soft px-3 py-2 text-[13px] text-danger-text"
          data-testid="limits-off"
        >
          <strong class="mr-1.5 font-mono text-[11px] tracking-[0.08em]">SLOTLIMITS AUS</strong>{{ m.limitsFree ? 'Spezialevent: Für diese Mission gelten keine Begrenzungen.' : 'Slotlimits dürfen überschritten werden; echte Verstöße brauchen eine Genehmigung.' }}
        </p>
        <MissionZeusEditor
          v-if="zeusMode"
          ref="editor"
          :mission-id="m.id"
          :can-approve="m.perms.approve"
          :occupants="occupants"
          @changed="refresh"
        />
        <template v-else>
          <div
            v-if="m.yesWithoutSlot"
            class="mb-4 flex flex-wrap items-center gap-3 rounded-md border border-line bg-surface-200 px-4 py-3 text-[13px]"
          >
            <span>„Ja“ ohne Slot: <strong>{{ m.yesWithoutSlot }}</strong> – werden zum Missionsbeginn automatisch zufällig auf Slots mit Freigabe gesetzt.</span>
            <EuButton
              v-if="m.perms.manage"
              size="s"
              variant="accent"
              :disabled="busy"
              data-testid="auto-assign"
              @click="call('zeus', { action: 'auto' }, 'Verteilt.')"
            >
              Jetzt verteilen
            </EuButton>
          </div>
          <EuNotice
            v-for="(c, n) in m.condLost"
            :key="n"
            variant="warn"
            class="mb-2"
          >
            {{ c }}
          </EuNotice>
          <div class="mb-5 flex flex-wrap items-center justify-end gap-4">
            <span class="flex flex-wrap items-center gap-3 font-mono text-[11px] text-ink-muted">
              BUDDYTEAMS
              <span
                v-for="b in BUDDY_TEAMS"
                :key="b.n"
                class="flex items-center gap-1"
              >
                <span
                  class="inline-block size-2 rounded-full"
                  :style="{ background: b.color }"
                />{{ b.n }} {{ b.name }}<template v-if="b.squad">
                  ({{ b.squad }})
                </template>
              </span>
            </span>
            <span class="flex items-center gap-1.5">
              <EuLabel>ANSICHT</EuLabel>
              <EuButton
                size="s"
                :aria-pressed="view === 'tiles'"
                @click="setView('tiles')"
              >▦ Kacheln</EuButton>
              <EuButton
                size="s"
                :aria-pressed="view === 'list'"
                @click="setView('list')"
              >☰ Liste</EuButton>
            </span>
          </div>
          <div
            v-for="r in rows"
            :key="r.key"
            class="mb-8"
          >
            <EuLabel
              as="h3"
              class="m-0 mb-3 border-b border-line pb-2"
            >
              {{ r.label.toUpperCase() }}
            </EuLabel>
            <div
              class="grid gap-4"
              :class="r.cls"
            >
              <MissionGroupCard
                v-for="g in r.groups"
                :key="g.key"
                :group="g"
                :radio="radioByGroup[g.key]"
                :list="view === 'list'"
                :busy="busy"
                :can-open="m.perms.manage"
                @join="(k: string, d: boolean) => call('slot', { action: 'take', key: k, dlcConfirmed: d })"
                @take="(k: string, d: boolean) => call('slot', { action: 'takeover', key: k, dlcConfirmed: d })"
                @leave="call('slot', { action: 'leave' })"
                @open="(o: boolean) => call('zeus', { action: 'open', groupKey: g.key, open: o })"
              />
            </div>
          </div>
        </template>
      </template>

      <MissionBriefing
        v-else-if="tab === 'brief'"
        :mission-id="m.id"
        :can-edit="m.perms.manage"
        :modset-version="m.modsetVersion"
        :data="m.briefing.data"
        :vars="m.briefing.vars"
        :open="m.briefing.open"
        :nets="m.briefing.nets"
        :radio="m.briefing.radio"
        :teams="briefTeams"
        :updated-at="m.briefing.updatedAt"
        :attachments="m.briefing.attachments"
        :event-type="m.type"
        :schedule="m.briefing.schedule"
        :vehicles="m.briefing.vehicles"
        :withheld="m.briefing.withheld"
        :sees-all="m.briefing.seesAll"
        :stand="['vor 1st UP', '1st UP', '2nd UP'][m.upsPassed] ?? ''"
        :ups-passed="m.upsPassed"
        @saved="refresh"
      />

      <MissionBingo
        v-else-if="tab === 'bingo'"
        :mission-id="m.id"
      />
      <MissionGallery
        v-else-if="tab === 'bilder'"
        :mission-id="m.id"
      />

      <template v-else>
        <EventReport
          v-if="m.operationId"
          :key="m.operationId"
          :event-id="m.operationId"
          embedded
        />
        <MissionAarForm
          v-else
          :mission-id="m.id"
          :date-text="dateText"
          :time-text="`${berlinTime(m.endsAt)} Uhr`"
          :start-text="`${berlinTime(m.startsAt)} Uhr`"
          :phase="m.over ? 'over' : m.running ? 'running' : 'before'"
          @published="aarPublished"
        />
        <MissionSkillPass
          v-if="m.type === 'training' && m.training?.skills.length"
          :key="`skills-${m.operationId ?? 0}`"
          :mission-id="m.id"
          class="mt-6 w-full"
        />
      </template>

      <!-- Schublade rechts: Teilnehmer oder Protokolle. v-show, damit der Inhalt auch geschlossen im Dokument steht. -->
      <div
        v-show="drawer"
        class="fixed inset-0 z-40 bg-black/50"
        aria-hidden="true"
        @click="drawer = ''"
      />
      <aside
        v-show="drawer === 'people'"
        class="fixed inset-y-0 right-0 z-50 flex w-[min(560px,100%)] flex-col overflow-y-auto border-l border-line bg-surface-100"
        aria-label="Teilnahmeübersicht"
        data-testid="participants"
      >
        <div class="sticky top-0 z-10 flex flex-col gap-2.5 border-b border-line bg-surface-100 px-4 pb-3 pt-4">
          <div class="flex items-center justify-between gap-3">
            <EuLabel>TEILNAHMEÜBERSICHT</EuLabel>
            <EuButton
              size="s"
              aria-label="Teilnahmeübersicht schließen"
              @click="drawer = ''"
            >
              Schließen <EuGlyph name="x" />
            </EuButton>
          </div>
          <div class="flex flex-wrap gap-1.5">
            <EuStatusChip
              v-for="c in counts"
              :key="c.st"
              :status="c.label"
              size="s"
            >
              {{ c.label.toUpperCase() }} {{ c.names.length }}
            </EuStatusChip>
            <EuChip
              size="s"
              variant="dim"
            >
              OFFEN {{ m.noResponse }}
            </EuChip>
          </div>
          <div
            role="group"
            aria-label="Filter Teilnahme"
            class="flex flex-wrap gap-1.5"
          >
            <EuButton
              size="s"
              :aria-pressed="tFilter === 'resp'"
              @click="tFilter = 'resp'"
            >
              Rückmeldungen ({{ m.participants.length }})
            </EuButton>
            <EuButton
              size="s"
              :aria-pressed="tFilter === 'all'"
              @click="tFilter = 'all'"
            >
              Alle Mitglieder ({{ m.participants.length + m.noResponse }})
            </EuButton>
          </div>
        </div>
        <div class="overflow-x-auto">
          <table
            class="w-full border-collapse text-[13px]"
            data-testid="participants-table"
          >
            <thead>
              <tr class="text-left font-mono text-[10px] tracking-[0.08em] text-ink-dim">
                <th
                  scope="col"
                  class="px-4 py-2 font-medium"
                >
                  SPIELER
                </th>
                <th
                  scope="col"
                  class="p-2 font-medium"
                >
                  STATUS
                </th>
                <th
                  scope="col"
                  class="py-2 pl-2 pr-4 font-medium"
                >
                  SLOT
                </th>
              </tr>
            </thead>
            <tbody>
              <template
                v-for="p in tableRows"
                :key="p.id"
              >
                <tr
                  class="border-t border-line align-top"
                  :class="p.id === m.me.memberId ? 'bg-accent-soft' : ''"
                >
                  <td class="px-4 py-1.5 font-semibold">
                    {{ p.callsign }}<span
                      v-if="p.comment"
                      class="block text-[12px] font-normal text-ink-muted"
                    >„{{ p.comment }}“</span><span
                      v-if="p.noReason"
                      class="block font-mono text-[10px] font-normal text-danger-text"
                    >OHNE GRUND · UNENTSCHULDIGT</span>
                  </td>
                  <td class="p-2 py-1.5">
                    <EuStatusChip
                      :status="STATUS_LABEL[p.status] ?? 'Offen'"
                      size="s"
                    />
                    <EuChip
                      v-if="p.absence"
                      size="s"
                      :variant="p.absence.status === 'approved' ? 'ok' : p.absence.status === 'rejected' ? 'danger' : 'pending'"
                      class="mt-1"
                    >
                      {{ p.absence.status === 'approved' ? 'Abmeldung bestätigt' : p.absence.status === 'rejected' ? 'Abmeldung abgelehnt' : 'Abmeldung offen' }}
                    </EuChip>
                  </td>
                  <td class="py-1.5 pl-2 pr-4 text-[12px] text-ink-soft">
                    {{ p.slot || '—' }}
                    <span
                      v-if="(m.perms.reserve && p.status !== 'no' && p.status !== 'leave' && p.status !== 'open') || (m.perms.offConfirm && p.absence?.status === 'pending') || m.perms.participation"
                      class="mt-1 flex flex-wrap gap-1"
                    >
                      <EuButton
                        v-if="m.perms.reserve && p.status !== 'no' && p.status !== 'leave' && p.status !== 'open'"
                        size="s"
                        variant="ghost"
                        :disabled="busy"
                        @click="call('reserve', { memberId: p.id, on: p.status !== 'reserve' })"
                      >
                        {{ p.status === 'reserve' ? 'Aufheben' : 'Reserve' }}
                      </EuButton>
                      <EuButton
                        v-if="m.perms.offConfirm && p.absence?.status === 'pending'"
                        size="s"
                        variant="accent"
                        :disabled="busy"
                        @click="call('absence', { memberId: p.id, approve: true }, 'Abmeldung bestätigt.')"
                      >
                        Bestätigen
                      </EuButton>
                      <EuButton
                        v-if="m.perms.participation"
                        size="s"
                        variant="ghost"
                        :aria-expanded="editFor === p.id"
                        :aria-label="`Teilnahme von ${p.callsign} ändern`"
                        @click="editFor === p.id ? (editFor = null) : startEdit(p)"
                      >
                        Ändern
                      </EuButton>
                    </span>
                  </td>
                </tr>
                <tr
                  v-if="editFor === p.id"
                  :class="p.id === m.me.memberId ? 'bg-accent-soft' : ''"
                >
                  <td
                    colspan="3"
                    class="px-4 pb-2.5 pt-0.5"
                  >
                    <span
                      class="flex flex-wrap items-center gap-1.5"
                      :data-testid="`participation-edit-${p.id}`"
                    >
                      <span
                        role="group"
                        :aria-label="`Neue Teilnahme von ${p.callsign}`"
                        class="flex flex-wrap gap-1"
                      >
                        <EuButton
                          v-for="o in PART_OPTIONS.filter(o => o.key !== 'remove' || (p.status !== 'open' && p.status !== 'leave'))"
                          :key="o.key"
                          size="s"
                          :variant="o.key === 'remove' && editStatus === 'remove' ? 'danger' : undefined"
                          :aria-pressed="editStatus === o.key"
                          @click="editStatus = o.key"
                        >
                          {{ o.label }}
                        </EuButton>
                      </span>
                      <span class="flex min-w-0 flex-1 basis-48 gap-1">
                        <EuInput
                          v-if="editStatus !== 'remove'"
                          v-model="editWhy"
                          size="s"
                          class="min-w-0 flex-1"
                          :placeholder="editStatus === 'no' ? 'Grund' : 'Kommentar'"
                          :aria-label="`Grund oder Kommentar für ${p.callsign}`"
                          @keydown.enter="saveEdit(p.id)"
                        />
                        <EuButton
                          size="s"
                          variant="primary"
                          :disabled="busy"
                          @click="saveEdit(p.id)"
                        >OK</EuButton>
                      </span>
                    </span>
                  </td>
                </tr>
              </template>
            </tbody>
          </table>
        </div>
      </aside>
      <aside
        v-show="drawer === 'help'"
        class="fixed inset-y-0 right-0 z-50 flex w-[min(520px,100%)] flex-col gap-4 overflow-y-auto border-l border-line bg-surface-100 p-4"
        aria-label="Anleitung zum Slotting"
        data-testid="slot-help"
      >
        <div class="flex items-center justify-between gap-3">
          <EuLabel>SO FUNKTIONIERT DAS SLOTTING</EuLabel>
          <EuButton
            size="s"
            aria-label="Anleitung schließen"
            @click="drawer = ''"
          >
            Schließen <EuGlyph name="x" />
          </EuButton>
        </div>
        <ol class="m-0 flex list-none flex-col gap-3 p-0 text-[14px] text-ink-soft">
          <li
            v-for="(h, n) in HELP_TITLES"
            :key="h"
            class="rounded-md border border-line bg-surface-200 px-4 py-3"
          >
            <strong class="mb-1 block font-display text-[15px] uppercase text-ink"><span class="mr-1.5 font-mono text-[12px] text-accent-text">{{ String(n + 1).padStart(2, '0') }}</span>{{ h }}</strong>
            <p
              v-if="n === 0"
              class="m-0"
            >
              Jedes Mitglied hat pro Rolle eine <strong class="text-ink">Slotfreigabe</strong>: freigeschaltet, fest ab 1st UP oder fest ab 2nd UP. Deine steht an jedem Slot.
            </p>
            <p
              v-else-if="n === 1"
              class="m-0"
            >
              Freigeschaltet: dein Slot ist sofort <strong class="text-ink">fest</strong>. Mit „1st UP“ bzw. „2nd UP“ wird er mit diesem UP fest – bis dahin kann übernehmen, wer schon fest wäre.
            </p>
            <p
              v-else-if="n === 2"
              class="m-0"
            >
              Ohne Freigabe kannst du dich trotzdem eintragen – der Slot zeigt dann deutlich <strong class="text-danger-text">OHNE FREIGABE</strong>, und das Slot-Protokoll vermerkt es. Der Zeus entfernt dich oder bestätigt dich – dann ist der Slot fest. Nur „verboten“ sperrt eine Rolle ganz.
            </p>
            <p
              v-else-if="n === 3"
              class="m-0"
            >
              „Ja“ ohne Slot: Du wirst vor Missionsbeginn zufällig auf einen freien Slot gesetzt, für den du eine Freigabe hast – oder du nimmst selbst einen zufälligen Slot.
            </p>
            <p
              v-else-if="n === 4"
              class="m-0"
            >
              Gesperrte Slots öffnen sich automatisch, sobald ihre Bedingung erfüllt ist („wenn Alpha voll“, „ab 15 Spielern“). „Voll“ zählt die Slots eines Teams ohne eigene Bedingung. „Bei Bedarf“ gibt der Zeus frei.
            </p>
            <p
              v-else-if="n === 5"
              class="m-0"
            >
              <strong class="text-ink">Feste Slots</strong> sind für einen Inhaber reserviert und können nicht überschrieben werden. Meldet er sich ab (Nein, Reserve, Urlaub), wird der Slot frei.
            </p>
          </li>
        </ol>
      </aside>
      <aside
        v-show="drawer === 'log'"
        class="fixed inset-y-0 right-0 z-50 flex w-[min(520px,100%)] flex-col gap-4 overflow-y-auto border-l border-line bg-surface-100 p-4"
        aria-label="Protokolle"
      >
        <div class="flex items-center justify-between gap-3">
          <EuLabel>PROTOKOLLE</EuLabel>
          <EuButton
            size="s"
            aria-label="Protokolle schließen"
            @click="drawer = ''"
          >
            Schließen <EuGlyph name="x" />
          </EuButton>
        </div>
        <EuCard label="SLOT-PROTOKOLL">
          <ul
            class="m-0 flex max-h-80 list-none flex-col gap-2 overflow-auto p-4 text-[12px]"
            data-testid="slot-log"
          >
            <li
              v-for="l in m.slotLog"
              :key="l.id"
              :class="l.tone === 'danger' ? 'text-danger-text' : l.tone === 'gold' ? 'text-gold-text' : 'text-ink-soft'"
            >
              <span class="mr-1.5 font-mono text-ink-dim">{{ fmtWhen(l.at) }}</span>{{ l.text }}
            </li>
            <li
              v-if="!m.slotLog.length"
              class="text-ink-muted"
            >
              Noch keine Einträge.
            </li>
          </ul>
        </EuCard>
        <EuCard
          v-if="m.missionLog.length"
          label="VERLAUF & ANKÜNDIGUNGEN"
        >
          <ul class="m-0 flex max-h-80 list-none flex-col gap-2.5 overflow-auto p-4 text-[12px]">
            <li
              v-for="l in m.missionLog"
              :key="l.id"
              :class="l.kind === 'reset' || l.kind === 'rejected' ? 'text-danger-text' : l.kind === 'slots_changed' ? 'text-gold-text' : 'text-ink-soft'"
            >
              <span class="mr-1.5 font-mono text-ink-dim">{{ fmtWhen(l.at) }}</span>
              <span class="whitespace-pre-line">{{ l.text }}</span>
              <ul
                v-if="l.items.length"
                class="m-0 mt-1 pl-4"
              >
                <li
                  v-for="(x, n) in l.items"
                  :key="n"
                >
                  {{ x }}
                </li>
              </ul>
            </li>
          </ul>
        </EuCard>
      </aside>
    </div>
  </PortalPage>
</template>
