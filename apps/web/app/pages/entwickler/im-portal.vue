<script setup lang="ts">
/*
 * Entwicklerportal › 11 Im Portal (nur Superuser): wer gerade im Portal ist, auf welcher Seite und in welchem Reiter.
 * Kacheln oben (online, abwesend, letzte 24 h, alter Stand, tippen gerade, Missionsseiten, Handy/Tablet, Fehler),
 * Liste nach Person oder nach Seite, Schublade mit Spur der letzten 30 Minuten. Rechts: Deploy-Zeitpunkt (tippt jemand,
 * läuft eine Mission?), Verlauf ohne Namen und was erfasst wird (Schalter). Die Seite fragt alle 10 Sekunden nach.
 * Daten: server/lib/presence-live.ts, Regeln @eudef/domain presence.ts.
 */
import { PRESENCE_DEVICE_LABEL } from '@eudef/domain'
import { apiError, fmtSlotTime, fmtWhen } from '~/utils/format'
import { placeArea, placeCrumbs, placeText, type PlaceCrumb } from '~/utils/presence-place'

definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Im Portal · Entwicklerportal · EUDEF', robots: 'noindex' })

const { data, error, refresh } = await useFetch('/api/dev/presence')
const poll = () => $fetch('/api/dev/presence', { query: { poll: '1' } }).then((d) => {
  data.value = d
}).catch(() => {})
const paused = ref(false)
let timer: ReturnType<typeof setInterval> | undefined
const tick = ref(Date.now())
let clock: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  timer = setInterval(() => !paused.value && document.visibilityState === 'visible' && void poll(), 10_000)
  clock = setInterval(() => (tick.value = Date.now()), 1000)
})
onBeforeUnmount(() => {
  clearInterval(timer)
  clearInterval(clock)
})

type Person = NonNullable<typeof data.value>['people'][number]
const people = computed(() => data.value?.people ?? [])
const missions = computed(() => data.value?.missions ?? {})
const here = computed(() => people.value.filter(p => p.state !== 'offline'))
const crumbsOf = (path: string): PlaceCrumb[] => placeCrumbs(path, missions.value)
const pl = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`
const mins = (iso: string) => Math.max(0, Math.floor((tick.value - new Date(iso).getTime()) / 60_000))
function dur(iso: string) {
  const m = mins(iso)
  if (m < 1) return `${Math.max(0, Math.floor((tick.value - new Date(iso).getTime()) / 1000))} s`
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`
}
const updated = computed(() => (data.value ? Math.max(0, Math.round((tick.value - new Date(data.value.now).getTime()) / 1000)) : 0))

/* Kacheln */
const counts = computed(() => {
  const h = here.value
  return {
    online: h.filter(p => p.state === 'online').length,
    idle: h.filter(p => p.state === 'idle').length,
    off: people.value.length - h.length,
    old: h.filter(p => p.old),
    typing: h.filter(p => p.typing),
    errors: h.filter(p => p.errors),
    mission: h.filter(p => p.place && /^\/portal\/(missionen|einsaetze)\/\d+$/.test(p.place.path)).length,
    mobile: h.filter(p => p.device !== 'desktop').length,
    app: h.filter(p => p.app).length,
    devices: (['desktop', 'phone', 'tablet'] as const).map(d => [d, h.filter(p => p.device === d).length] as const).filter(([, n]) => n),
  }
})

/* Liste */
type Filter = 'all' | 'online' | 'idle' | 'old' | 'typing' | 'off'
const filter = ref<Filter>('all')
const view = ref<'people' | 'pages'>('people')
const q = ref('')
const FILTERS = computed(() => [
  { key: 'all' as const, label: 'Alle da', n: here.value.length },
  { key: 'online' as const, label: 'Online', n: counts.value.online },
  { key: 'idle' as const, label: 'Abwesend', n: counts.value.idle },
  { key: 'old' as const, label: 'Alter Stand', n: counts.value.old.length },
  { key: 'typing' as const, label: 'Tippt', n: counts.value.typing.length },
  { key: 'off' as const, label: 'Kürzlich weg', n: counts.value.off },
])
const shown = computed(() => {
  const needle = q.value.trim().toLowerCase()
  return people.value.filter((p) => {
    if (needle && !`${p.callsign} ${p.place ? placeText(crumbsOf(p.place.path), p.place.tab) : ''}`.toLowerCase().includes(needle)) return false
    switch (filter.value) {
      case 'online': return p.state === 'online'
      case 'idle': return p.state === 'idle'
      case 'old': return p.state !== 'offline' && p.old
      case 'typing': return p.state !== 'offline' && p.typing
      case 'off': return p.state === 'offline'
      default: return p.state !== 'offline'
    }
  })
})
/* Nach Seite: Bereich › Seite › Reiter mit den Personen */
const tree = computed(() => {
  const areas = new Map<string, { n: number, pages: Map<string, { crumbs: PlaceCrumb[], n: number, tabs: Map<string, Person[]> }> }>()
  for (const p of shown.value) {
    if (p.state === 'offline') continue
    const crumbs = p.place ? crumbsOf(p.place.path) : [{ no: '', label: 'Ort unbekannt' }]
    const area = placeArea(crumbs)
    const a = areas.get(area) ?? { n: 0, pages: new Map() }
    a.n++
    const key = crumbs.map(c => c.label).join(' › ')
    const page = a.pages.get(key) ?? { crumbs, n: 0, tabs: new Map() }
    page.n++
    const tab = p.place?.tab ?? ''
    page.tabs.set(tab, [...(page.tabs.get(tab) ?? []), p])
    a.pages.set(key, page)
    areas.set(area, a)
  }
  const max = Math.max(1, ...[...areas.values()].map(a => a.n))
  return [...areas.entries()].sort((x, y) => y[1].n - x[1].n).map(([label, a]) => ({
    label,
    n: a.n,
    share: a.n / max,
    pages: [...a.pages.values()].sort((x, y) => y.n - x.n).map(pg => ({ ...pg, tabs: [...pg.tabs.entries()] })),
  }))
})

/* Schublade */
const openId = ref<number | null>(null)
const open = computed(() => people.value.find(p => p.id === openId.value) ?? null)

/* Aktionen */
const toast = useToast()
const busy = ref(false)
async function nudge(memberIds?: number[]) {
  busy.value = true
  try {
    const res = await $fetch('/api/dev/presence/nudge', { method: 'POST', body: memberIds ? { memberIds } : {} })
    toast.add({ title: res.tabs ? `Hinweis „Bitte neu laden“ an ${pl(res.tabs, 'Tab', 'Tabs')} geschickt. Er erscheint mit dem nächsten Herzschlag, nie während jemand tippt.` : 'Kein offener Tab mit altem Stand (mehr).', color: 'success' })
    await poll()
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = false
  }
}
async function saveSettings(patch: { place?: boolean, log?: boolean }) {
  if (!data.value) return
  try {
    const body = { ...data.value.settings, ...patch }
    await $fetch('/api/dev/presence/settings', { method: 'POST', body })
    toast.add({ title: patch.place === false ? 'Aus: Seite und Reiter werden nicht mehr erfasst, Spuren sind gelöscht.' : 'Gespeichert.', color: 'success' })
    await refresh()
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
}

/* Deploy-Zeitpunkt */
const deployState = computed(() => {
  const m = data.value?.mission
  if (m?.running) return 'err' as const
  return counts.value.typing.length ? 'warn' as const : 'ok' as const
})
const AMPEL = { ok: 'bg-ok-text', warn: 'bg-warn', err: 'bg-danger-text' } as const
const BTN = 'inline-flex items-center justify-center gap-2 border font-sans font-semibold no-underline cursor-pointer aria-pressed:border-transparent aria-pressed:bg-accent-soft aria-pressed:text-accent-text border-line-control bg-bg text-ink min-h-9 rounded-sm px-3 text-[12px]'
</script>

<template>
  <PortalPage title="Im Portal">
    <p
      v-if="error && !data"
      class="m-0 rounded-md border border-line bg-surface-200 p-5 text-[14px] text-ink-muted"
    >
      {{ apiError(error).message }}
    </p>
    <div
      v-else-if="data"
      class="flex flex-col gap-5"
    >
      <div class="flex flex-wrap items-start justify-between gap-3">
        <p class="m-0 max-w-[820px] text-[14px] text-ink-soft">
          Wer gerade im Portal ist, <b class="text-ink">auf welcher Seite und in welchem Reiter</b>. Gemeldet wird beim Seitenwechsel und mit dem
          Herzschlag jede Minute; die Liste fragt alle 10 s nach. Klick auf eine Person zeigt ihre Spur der letzten 30 Minuten.
        </p>
        <button
          type="button"
          class="inline-flex cursor-pointer items-center gap-2 rounded-xs border border-line-strong bg-transparent px-3 py-2.5 font-mono text-[12px] leading-none text-ink-muted hover:border-accent"
          :aria-pressed="paused"
          data-testid="presence-pause"
          @click="paused = !paused"
        >
          <span
            class="size-2 rounded-full"
            :class="paused ? 'bg-ink-dim' : 'bg-ok-text motion-safe:animate-pulse'"
          />
          {{ paused ? 'ANGEHALTEN · WEITER' : `LIVE · VOR ${updated} S` }}
        </button>
      </div>

      <div
        class="grid grid-cols-[repeat(auto-fill,minmax(160px,1fr))] gap-3"
        data-testid="presence-tiles"
      >
        <button
          v-for="t in [
            { key: 'online', label: 'Online', value: counts.online, sub: 'aktiv in den letzten 5 min', state: 'ok' },
            { key: 'idle', label: 'Abwesend', value: counts.idle, sub: 'Fenster offen, keine Eingabe', state: counts.idle ? 'warn' : 'ok' },
            { key: 'day', label: 'Letzte 24 h', value: data.day.people, sub: data.day.peak ? `Spitze ${data.day.peak}${data.day.peakAt ? ` um ${fmtSlotTime(data.day.peakAt)}` : ''}` : 'noch kein Verlauf', state: 'run' },
            { key: 'old', label: 'Alter Stand', value: counts.old.length, sub: counts.old.length ? 'laden das Portal noch mit dem alten Stand' : 'alle auf dem laufenden Stand', state: counts.old.length ? 'warn' : 'ok' },
            { key: 'typing', label: 'Tippen gerade', value: counts.typing.length, sub: counts.typing.length ? counts.typing.map(p => p.callsign).join(', ') : 'keine offenen Eingaben', state: counts.typing.length ? 'warn' : 'ok' },
            { key: 'pages', label: 'Auf Missionsseiten', value: counts.mission, sub: 'Slotliste, Briefing, AAR …', state: 'run' },
            { key: 'mobile', label: 'Handy & Tablet', value: counts.mobile, sub: `${counts.devices.map(([d, n]) => `${n} ${PRESENCE_DEVICE_LABEL[d]}`).join(' · ') || '–'} · ${counts.app} als App`, state: 'run' },
            { key: 'errors', label: 'Fehler in Sitzungen', value: counts.errors.length, sub: counts.errors.length ? 'mit Absturz in einem offenen Tab' : 'keine Abstürze', state: counts.errors.length ? 'err' : 'ok' },
          ]"
          :key="t.key"
          type="button"
          class="flex min-w-0 cursor-pointer flex-col gap-1.5 rounded-md border border-l-[3px] border-line bg-surface-200 px-4 py-3.5 text-left font-sans text-inherit hover:border-accent"
          :class="{ ok: 'border-l-ok-text', warn: 'border-l-warn', err: 'border-l-danger-text', run: 'border-l-accent' }[t.state]"
          :data-testid="`presence-tile-${t.key}`"
          @click="t.key === 'pages' ? (view = 'pages', filter = 'all') : (['online', 'idle', 'old', 'typing'].includes(t.key) ? (view = 'people', filter = t.key as Filter) : t.key === 'errors' && counts.errors[0] ? (openId = counts.errors[0].id) : null)"
        >
          <EuLabel>{{ t.label }}</EuLabel>
          <span class="font-display text-[30px] leading-none font-bold text-ink uppercase">{{ t.value }}</span>
          <span class="text-[12px] leading-[1.4] break-words text-ink-muted">{{ t.sub }}</span>
        </button>
      </div>

      <div
        v-if="counts.old.length"
        class="flex flex-wrap items-center gap-3 rounded-md border border-warn bg-warn-soft px-5 py-3 text-[14px]"
        data-testid="presence-old"
      >
        <span class="size-2.5 shrink-0 rounded-full bg-warn" />
        <span class="min-w-[240px] flex-1 text-ink-soft">
          <b class="text-ink">{{ pl(counts.old.length, 'Person läuft', 'Personen laufen') }} noch mit dem alten Stand</b>
          ({{ counts.old.map(p => p.callsign).join(', ') }}). Bis sie neu laden, fehlen ihnen neue Knöpfe, und alte Seitenteile können abstürzen.
        </span>
        <EuChip
          v-if="counts.old.every(p => p.nudged)"
          variant="free"
        >
          Aufgefordert
        </EuChip>
        <EuButton
          v-else
          variant="warn"
          size="s"
          :disabled="busy"
          data-testid="presence-nudge"
          @click="nudge()"
        >
          Zum Neuladen auffordern
        </EuButton>
      </div>

      <div class="grid items-start gap-4 min-[1200px]:grid-cols-[minmax(0,1.65fr)_minmax(340px,1fr)]">
        <EuCard data-testid="presence-list">
          <template #head>
            <EuLabel>{{ view === 'people' ? 'WER IST DA' : 'WO SIND DIE LEUTE' }}</EuLabel>
          </template>
          <template #aside>
            <span class="text-[12px] text-ink-dim">{{ here.length }} im Portal · {{ counts.off }} kürzlich weg</span>
          </template>
          <div class="flex flex-wrap items-center gap-3 border-b border-line px-5 py-3">
            <div
              class="flex gap-1.5"
              role="group"
              aria-label="Ansicht"
            >
              <button
                v-for="v in [{ key: 'people', label: 'Nach Person' }, { key: 'pages', label: 'Nach Seite' }] as const"
                :key="v.key"
                type="button"
                :aria-pressed="view === v.key"
                :class="BTN"
                :data-testid="`presence-view-${v.key}`"
                @click="view = v.key"
              >
                {{ v.label }}
              </button>
            </div>
            <div
              class="flex flex-wrap gap-1.5"
              role="group"
              aria-label="Filter"
            >
              <button
                v-for="f in FILTERS"
                :key="f.key"
                type="button"
                :aria-pressed="filter === f.key"
                :class="BTN"
                :data-testid="`presence-filter-${f.key}`"
                @click="filter = f.key"
              >
                {{ f.label }} <span class="font-mono text-[11px] text-ink-dim">{{ f.n }}</span>
              </button>
            </div>
            <EuInput
              v-model="q"
              type="search"
              placeholder="Rufname oder Seite"
              aria-label="Rufname oder Seite suchen"
              class="ml-auto min-w-[200px]"
            />
          </div>

          <p
            v-if="!shown.length"
            class="m-0 px-5 py-4 text-[14px] text-ink-muted"
          >
            {{ filter === 'all' && !q ? 'Gerade ist niemand im Portal.' : 'Niemand passt zum Filter.' }}
          </p>
          <div
            v-else-if="view === 'people'"
            class="overflow-x-auto"
          >
            <table class="w-full border-collapse text-[13px]">
              <thead>
                <tr class="text-left font-mono text-[10.5px] tracking-[0.12em] text-ink-dim uppercase">
                  <th class="px-3 py-2.5 font-medium">
                    Person
                  </th>
                  <th class="px-3 py-2.5 font-medium">
                    Wo
                  </th>
                  <th class="px-3 py-2.5 font-medium whitespace-nowrap">
                    Hier seit
                  </th>
                  <th class="px-3 py-2.5 font-medium max-[899px]:hidden">
                    Gerät
                  </th>
                  <th class="px-3 py-2.5 font-medium">
                    Hinweise
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="p in shown"
                  :key="p.id"
                  class="cursor-pointer border-t border-line align-top hover:bg-surface-300 aria-selected:bg-accent-soft"
                  :class="p.state === 'offline' ? 'opacity-60' : ''"
                  :aria-selected="openId === p.id"
                  data-testid="presence-row"
                  @click="openId = p.id"
                >
                  <td class="px-3 py-2.5">
                    <div class="flex items-center gap-2.5">
                      <PresenceDot
                        :state="p.state"
                        :last-seen-at="p.lastSeenAt"
                      />
                      <div class="min-w-0">
                        <b
                          class="text-[14px] font-semibold whitespace-nowrap text-ink"
                          data-testid="presence-name"
                        >{{ p.callsign }}</b>
                        <div class="text-[12px] text-ink-dim">
                          {{ p.rank?.name ?? 'ohne Rang' }}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td
                    class="px-3 py-2.5"
                    data-testid="presence-place"
                  >
                    <template v-if="p.state === 'offline'">
                      <span class="text-[12px] text-ink-dim">zuletzt: {{ p.place ? placeText(crumbsOf(p.place.path), p.place.tab) : '–' }}</span>
                    </template>
                    <template v-else-if="p.place">
                      <DevPresencePlace :crumbs="crumbsOf(p.place.path)" />
                      <div v-if="p.place.tab">
                        <span
                          class="mt-1 inline-flex rounded-xs bg-accent-soft px-1.75 py-px font-mono text-[11px] text-accent-text"
                          data-testid="presence-tab"
                        >{{ p.place.tab }}</span>
                      </div>
                    </template>
                    <span
                      v-else
                      class="text-[12px] text-ink-dim"
                    >{{ data.settings.place ? 'Ort noch nicht gemeldet' : 'Erfassung aus' }}</span>
                  </td>
                  <td class="px-3 py-2.5 whitespace-nowrap">
                    <template v-if="p.state === 'offline'">
                      <span class="font-mono text-[12px] text-ink-muted">weg seit {{ dur(p.lastSeenAt) }}</span>
                    </template>
                    <template v-else>
                      <span class="font-mono text-[12px] text-ink">{{ p.place ? dur(p.place.at) : '–' }}</span>
                      <div class="text-[12px] text-ink-dim">
                        Sitzung {{ dur(p.startedAt) }}
                      </div>
                    </template>
                  </td>
                  <td class="px-3 py-2.5 max-[899px]:hidden">
                    <span class="text-ink">{{ PRESENCE_DEVICE_LABEL[p.device] }}</span>
                    <div class="text-[12px] text-ink-dim">
                      {{ p.browser || '–' }}{{ p.app ? ' · App' : '' }}
                    </div>
                  </td>
                  <td class="px-3 py-2.5">
                    <DevPresenceBadges
                      :p="p"
                      :me="data.me"
                    />
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <div
            v-else
            class="flex flex-col"
            data-testid="presence-tree"
          >
            <div
              v-for="a in tree"
              :key="a.label"
              class="border-t border-line px-5 py-3 first:border-t-0"
            >
              <div class="flex items-center gap-2.5 text-[14px] font-semibold text-ink">
                <span class="min-w-[170px]">{{ a.label }}</span>
                <span class="h-1.5 max-w-[220px] flex-1 overflow-hidden rounded-full bg-surface-300"><span
                  class="block h-full rounded-full bg-accent"
                  :style="{ width: `${Math.round(a.share * 100)}%` }"
                /></span>
                <span class="min-w-6 text-right font-display text-[20px] font-bold">{{ a.n }}</span>
              </div>
              <div
                v-for="pg in a.pages"
                :key="pg.crumbs.map(c => c.label).join('>')"
                class="mt-2 ml-3.5 border-l border-line-strong pl-3"
              >
                <div class="flex items-center gap-2 text-[13px] text-ink-soft">
                  <DevPresencePlace
                    :crumbs="pg.crumbs"
                    short
                  />
                  <span class="font-mono text-[11px] text-ink-dim">{{ pg.n }}</span>
                </div>
                <div
                  v-for="[tab, list] in pg.tabs"
                  :key="tab"
                  class="mt-1.5 ml-1 flex items-start gap-2 text-[12px]"
                >
                  <span
                    v-if="tab"
                    class="inline-flex rounded-xs bg-accent-soft px-1.75 py-px font-mono text-[11px] text-accent-text"
                  >{{ tab }}</span>
                  <span
                    v-else
                    class="min-w-[60px] text-ink-dim"
                  >ohne Reiter</span>
                  <span class="flex flex-wrap gap-1">
                    <button
                      v-for="p in list"
                      :key="p.id"
                      type="button"
                      class="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-line-strong bg-bg py-px pr-2 pl-1.5 font-sans text-[12px] text-ink hover:border-accent"
                      data-testid="presence-person"
                      @click="openId = p.id"
                    >
                      <PresenceDot :state="p.state" />{{ p.callsign }}<EuGlyph
                        v-if="p.typing"
                        name="pencil"
                      />
                    </button>
                  </span>
                </div>
              </div>
            </div>
          </div>
        </EuCard>

        <div class="flex flex-col gap-4">
          <EuCard
            label="DEPLOY-ZEITPUNKT"
            data-testid="presence-deploy"
          >
            <div class="flex flex-col gap-3 px-5 py-4 text-[13px] text-ink-soft">
              <div class="flex items-start gap-3">
                <span
                  class="mt-0.5 size-3.5 shrink-0 rounded-full"
                  :class="AMPEL[deployState]"
                />
                <p
                  class="m-0"
                  data-testid="presence-deploy-text"
                >
                  <template v-if="data.mission.running">
                    <b class="text-ink">Lieber warten.</b> {{ data.mission.running.title }} läuft gerade.
                  </template>
                  <template v-else-if="counts.typing.length">
                    <b class="text-ink">Lieber kurz warten.</b> {{ counts.typing.length === 1 ? 'Eine Person tippt' : `${counts.typing.length} Personen tippen` }} gerade:
                    {{ counts.typing.map(p => `${p.callsign}${p.place ? ` (${placeText(crumbsOf(p.place.path), p.place.tab)})` : ''}`).join(', ') }}.
                    Ein Deploy startet das Portal neu; Missionsentwürfe speichern sich selbst, andere Eingaben nicht.
                  </template>
                  <template v-else>
                    <b class="text-ink">Guter Moment.</b> Niemand tippt gerade, keine Mission läuft.
                  </template>
                </p>
              </div>
              <ul class="m-0 flex list-disc flex-col gap-1 pl-5">
                <li v-if="!data.mission.running">
                  {{ data.mission.next ? `Nächste Mission: ${data.mission.next.title}, ${fmtWhen(data.mission.next.startsAt)}` : 'Keine Mission geplant' }}
                </li>
                <li>{{ pl(here.length, 'Person', 'Personen') }} im Portal, {{ counts.mission }} davon auf Missionsseiten</li>
              </ul>
            </div>
          </EuCard>

          <EuCard data-testid="presence-chart">
            <template #head>
              <EuLabel>VERLAUF · LETZTE 24 H</EuLabel>
            </template>
            <template #aside>
              <span class="text-[12px] text-ink-dim">nur Anzahlen, keine Namen</span>
            </template>
            <div class="flex flex-col gap-2 px-5 py-4">
              <DevPresenceChart :points="data.chart" />
              <div class="flex flex-wrap gap-3.5 text-[12px] text-ink-muted">
                <span><i class="mr-1.5 inline-block h-0.75 w-3.5 rounded-full bg-accent align-middle" />Im Portal (höchster Stand je 15 min)</span>
                <span><i class="mr-1.5 inline-block h-0.75 w-3.5 rounded-full bg-ink-dim align-middle" />Ø gleiche Uhrzeit, 7 Tage davor</span>
              </div>
            </div>
          </EuCard>

          <EuCard
            label="WAS ERFASST WIRD"
            data-testid="presence-privacy"
          >
            <div class="flex flex-col gap-4 px-5 py-4 text-[13px]">
              <label class="flex cursor-pointer items-start gap-3">
                <EuCheck
                  :checked="data.settings.place"
                  data-testid="presence-setting-place"
                  @change="saveSettings({ place: ($event.target as HTMLInputElement).checked })"
                />
                <span><b class="text-ink">Seite und Reiter erfassen</b><br><span class="text-ink-muted">Aus = hier nur noch online/abwesend wie in 03 Mitglieder; Spuren werden sofort gelöscht.</span></span>
              </label>
              <label class="flex cursor-pointer items-start gap-3">
                <EuCheck
                  :checked="data.settings.log"
                  data-testid="presence-setting-log"
                  @change="saveSettings({ log: ($event.target as HTMLInputElement).checked })"
                />
                <span><b class="text-ink">Aufrufe dieser Seite protokollieren</b><br><span class="text-ink-muted">Wer „Im Portal“ geöffnet hat und wann (höchstens alle 10 min ein Eintrag).</span></span>
              </label>
              <div>
                <EuLabel>ERFASST</EuLabel>
                <ul class="mt-1.5 mb-0 flex list-disc flex-col gap-1 pl-5 text-ink-soft">
                  <li>Seite und Reiter als Name aus der Navigation, keine Inhalte und keine Eingaben</li>
                  <li>„Tippt“ nur als Ja/Nein</li>
                  <li>Gerätetyp, Browser-Familie, System, Fenstergröße, App ja/nein, Portal-Stand, Zahl der Abstürze</li>
                  <li>Spur der letzten 30 min, danach gelöscht</li>
                  <li>Verlauf nur als Anzahl je 15 min (ohne Namen), 30 Tage</li>
                </ul>
              </div>
              <div>
                <EuLabel>NICHT ERFASST</EuLabel>
                <ul class="mt-1.5 mb-0 flex list-disc flex-col gap-1 pl-5 text-ink-soft">
                  <li>IP-Adresse, voller Browser-Kennstring, Klicks, Scrollen, Mausbewegungen</li>
                  <li>Wessen Personalakte jemand ansieht (nur „anderes Mitglied“)</li>
                  <li>Gäste auf der Startseite</li>
                </ul>
              </div>
              <p
                v-if="data.settings.log && data.views.length"
                class="m-0 text-[12px] text-ink-dim"
                data-testid="presence-views"
              >
                Zuletzt angesehen: {{ data.views.map(v => `${v.callsign} ${fmtSlotTime(v.at)}`).join(' · ') }}
              </p>
              <p class="m-0 text-[12px] text-ink-dim">
                Sichtbar nur für Superuser. Mitglieder sehen weiter nur den Punkt. Steht in der Datenschutzerklärung (Abschnitt 6) und in der Datenauskunft.
              </p>
            </div>
          </EuCard>
        </div>
      </div>
    </div>

    <template v-if="open && data">
      <div
        class="fixed inset-0 z-40 bg-black/50"
        aria-hidden="true"
        @click="openId = null"
      />
      <DevPresenceDrawer
        :p="open"
        :me="data.me"
        :missions="data.missions"
        :place-on="data.settings.place"
        :busy="busy"
        @close="openId = null"
        @nudge="nudge([open.id])"
      />
    </template>
  </PortalPage>
</template>
