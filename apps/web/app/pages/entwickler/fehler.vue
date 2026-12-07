<script setup lang="ts">
/*
 * Entwicklerportal › 05 Fehlerprotokoll (nur Superuser): Fehler des Portals selbst, Server (500er, unbehandelt) und
 * Browser (Abstürze), gleiche Ursache = eine Gruppe. Oben die Zahlen der letzten 24 h, darunter die Gruppen mit
 * Stundenbalken; ein Klick öffnet den Drawer (Stacktrace, Vorkommen, Anfrage, Ticket/Ignorieren/Behoben).
 * „Nach Deploy erwartet“ (alte Tabs nach einem Deploy) zählt oben nicht mit. ?g=<id> öffnet eine Gruppe direkt
 * (Rückweg aus dem BUG-Ticket). Die Seite fragt jede Minute neu.
 */
import { ERROR_SOURCE_LABEL, ERROR_STATE_LABEL, type ErrorState, sparkHeights } from '@eudef/domain'
import type { ErrorListGroup } from '../../../server/lib/errors-log'
import { apiError, fmtAgo, fmtWhen } from '~/utils/format'

definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Fehlerprotokoll · Entwicklerportal · EUDEF', robots: 'noindex' })

const { data, error, refresh } = await useFetch('/api/dev/errors')
const { refresh: refreshStatus } = useDevStatus()
const route = useRoute()
const router = useRouter()

const now = ref(Date.now())
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  timer = setInterval(() => {
    now.value = Date.now()
    void refresh()
  }, 60_000)
})
onBeforeUnmount(() => clearInterval(timer))

/* Filter */
type StateFilter = 'open' | 'all' | 'expected' | 'ticket' | 'ignored' | 'fixed'
const STATE_FILTERS: { key: StateFilter, label: string }[] = [
  { key: 'open', label: 'Offen' },
  { key: 'all', label: 'Alle' },
  { key: 'expected', label: 'Nach Deploy erwartet' },
  { key: 'ticket', label: 'Mit Ticket' },
  { key: 'ignored', label: 'Ignoriert' },
  { key: 'fixed', label: 'Behoben' },
]
const SOURCE_FILTERS = [{ key: 'all', label: 'Alle Quellen' }, { key: 'server', label: 'Server' }, { key: 'browser', label: 'Browser' }] as const
const stateFilter = ref<StateFilter>('open')
const sourceFilter = ref<'all' | 'server' | 'browser'>('all')
const search = ref('')
const groups = computed(() => data.value?.groups ?? [])
const countOf = (f: StateFilter) => groups.value.filter(g => f === 'all' || g.state === f).length
const visible = computed(() => {
  const q = search.value.trim().toLowerCase()
  return groups.value.filter((g) => {
    if (stateFilter.value !== 'all' && g.state !== stateFilter.value) return false
    if (sourceFilter.value !== 'all' && g.source !== sourceFilter.value) return false
    if (!q) return true
    const hay = [g.title, g.location, g.file ?? '', g.page ?? '', g.ticket?.key ?? ''].join('\n').toLowerCase()
    return q.split(/\s+/).every(t => hay.includes(t))
  })
})

const live = computed(() => data.value?.live)
const liveLabel = computed(() => (live.value?.number ? `#${live.value.number}` : live.value?.short ?? null))

/* Darstellung je Stand */
const EDGE: Record<ErrorState, string> = { open: 'bg-danger-text', expected: 'bg-warn', ticket: 'bg-accent', ignored: 'bg-line-strong', fixed: 'bg-ok-text' }
const SPARK: Record<ErrorState, string> = { open: 'bg-danger-text', expected: 'bg-warn', ticket: 'bg-accent', ignored: 'bg-ink-dim', fixed: 'bg-ok-text' }
const CHIP: Record<ErrorState, 'danger' | 'reserve' | 'ok' | 'dim' | 'free'> = { open: 'danger', expected: 'reserve', ticket: 'ok', ignored: 'dim', fixed: 'free' }
const pl = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/* Drawer: ?g=<id> */
const selId = computed(() => {
  const g = Number(route.query.g)
  return Number.isInteger(g) && g > 0 ? g : null
})
function open(g: ErrorListGroup) {
  router.replace({ query: { ...route.query, g: String(g.id) } })
}
function close() {
  const { g: _g, ...rest } = route.query
  router.replace({ query: rest })
}
async function onChanged() {
  await refresh()
  void refreshStatus()
}
</script>

<template>
  <PortalPage title="Fehlerprotokoll">
    <p
      v-if="error && !data"
      class="m-0 rounded-md border border-line bg-surface-200 p-5 text-[14px] text-ink-muted"
      data-testid="errors-error"
    >
      {{ apiError(error).message }}
    </p>
    <div
      v-else-if="data"
      class="flex flex-col gap-5"
    >
      <p class="m-0 max-w-[820px] text-[14px] text-ink-soft">
        Serverfehler (500er) und Abstürze im Browser, <b class="text-ink">gleiche Ursache = eine Gruppe</b> (Meldung + oberste eigene Code-Zeile).
        400er wie „keine Berechtigung“ zählen nicht.
      </p>

      <EuStats
        min="170px"
        data-testid="errors-stats"
      >
        <EuStat
          label="Fehler 24 h"
          :value="data.stats.events24h"
          sub="ohne erwartete und ignorierte"
          data-testid="errors-stat-24h"
        />
        <EuStat
          label="Offene Gruppen"
          :value="data.stats.open"
          data-testid="errors-stat-open"
        />
        <EuStat
          :label="liveLabel ? `Neu seit ${liveLabel}` : 'Neu seit dem Start'"
          :value="data.stats.fresh"
          :sub="`Stand läuft seit ${fmtAgo(data.live.since, now)}`"
          data-testid="errors-stat-fresh"
        />
        <EuStat
          label="Betroffene Personen"
          :value="data.stats.people24h"
          sub="angemeldet, letzte 24 h"
          data-testid="errors-stat-people"
        />
      </EuStats>

      <div class="flex flex-wrap items-end gap-3">
        <div
          class="flex flex-wrap gap-1.5"
          role="group"
          aria-label="Stand"
        >
          <EuButton
            v-for="f in STATE_FILTERS"
            :key="f.key"
            size="s"
            :aria-pressed="stateFilter === f.key"
            :data-testid="`errors-filter-${f.key}`"
            @click="stateFilter = f.key"
          >
            {{ f.label }} <span class="font-mono text-[11px] text-ink-dim">{{ countOf(f.key) }}</span>
          </EuButton>
        </div>
        <div
          class="flex flex-wrap gap-1.5"
          role="group"
          aria-label="Quelle"
        >
          <EuButton
            v-for="f in SOURCE_FILTERS"
            :key="f.key"
            size="s"
            :aria-pressed="sourceFilter === f.key"
            :data-testid="`errors-source-${f.key}`"
            @click="sourceFilter = f.key"
          >
            {{ f.label }}
          </EuButton>
        </div>
        <EuInput
          v-model="search"
          size="s"
          type="search"
          class="min-w-[240px] flex-1"
          placeholder="Suchen: Meldung, Datei, Seite"
          aria-label="Fehlergruppen durchsuchen"
          data-testid="errors-search"
        />
      </div>

      <EuCard data-testid="errors-list">
        <EuCardHead>
          <EuLabel>FEHLERGRUPPEN ({{ visible.length }})</EuLabel>
          <span class="text-[12px] text-ink-dim">Balken = letzte 24 h je Stunde</span>
        </EuCardHead>
        <p
          v-if="!visible.length"
          class="m-0 px-5 py-4 text-[14px] text-ink-muted"
        >
          Keine Fehler in dieser Auswahl.
        </p>
        <ul
          v-else
          class="m-0 list-none p-0"
        >
          <li
            v-for="g in visible"
            :key="g.id"
            class="border-t border-line first:border-t-0"
          >
            <button
              type="button"
              class="grid w-full cursor-pointer grid-cols-[4px_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 bg-transparent py-3 pr-5 pl-0 text-left font-sans hover:bg-surface-300 aria-[current=true]:bg-surface-300 min-[900px]:grid-cols-[4px_minmax(0,1fr)_90px_150px_140px]"
              :aria-current="selId === g.id"
              :data-state="g.state"
              data-testid="errors-row"
              @click="open(g)"
            >
              <span
                class="h-full min-h-10 self-stretch rounded-r-xs"
                :class="EDGE[g.state]"
              />
              <span class="flex min-w-0 flex-col gap-1.5">
                <span class="truncate font-mono text-[13px] text-ink">{{ g.title }}</span>
                <span class="flex flex-wrap items-center gap-1.5 text-[12px] text-ink-muted">
                  <EuChip
                    size="s"
                    variant="muted"
                  >{{ ERROR_SOURCE_LABEL[g.source] }}</EuChip>
                  <span class="font-mono">{{ g.location }}</span>
                  <EuChip
                    v-if="g.fresh"
                    size="s"
                    variant="danger"
                    data-testid="errors-fresh"
                  >{{ liveLabel ? `NEU SEIT ${liveLabel}` : 'NEU' }}</EuChip>
                  <EuChip
                    v-if="g.ticket"
                    size="s"
                    variant="ok"
                    data-testid="errors-ticket"
                  >{{ g.ticket.key }} · {{ g.ticket.statusLabel }}</EuChip>
                  <EuChip
                    v-else
                    size="s"
                    :variant="CHIP[g.state]"
                    data-testid="errors-state"
                  >{{ ERROR_STATE_LABEL[g.state] }}</EuChip>
                </span>
              </span>
              <span class="flex flex-col items-end text-right">
                <span
                  class="font-display text-[22px] leading-none font-bold text-ink"
                  data-testid="errors-count"
                >{{ g.count }}×</span>
                <small class="text-[11px] text-ink-dim">{{ g.people ? pl(g.people, 'Person', 'Personen') : 'ohne Person' }}</small>
              </span>
              <span
                class="flex h-7 items-end gap-px max-[899px]:col-span-2 max-[899px]:col-start-2"
                :aria-label="`${g.count24h} in den letzten 24 Stunden`"
                role="img"
              >
                <i
                  v-for="(h, i) in sparkHeights(g.spark)"
                  :key="i"
                  class="block flex-1 rounded-t-[1px]"
                  :class="[SPARK[g.state], g.spark[i] ? '' : 'opacity-25']"
                  :style="{ height: `${h}%` }"
                />
              </span>
              <span class="text-[12px] leading-[1.5] text-ink-muted max-[899px]:hidden">
                zuletzt {{ fmtAgo(g.lastSeenAt, now) }}<br>erstmals {{ fmtWhen(g.firstSeenAt) }}
              </span>
            </button>
          </li>
        </ul>
      </EuCard>
      <p class="m-0 max-w-[820px] text-[12px] text-ink-dim">
        Gespeichert werden Meldung, Stacktrace, Ort (Anfrage ohne Inhalt bzw. Pfad der Seite ohne Abfrage), Browser (Name, Version, System)
        und bei Angemeldeten die Person, nur um sie zu zählen. Keine IP. Einzelne Vorkommen werden nach 30 Tagen gelöscht, Gruppen bleiben.
      </p>
    </div>

    <Teleport to="body">
      <template v-if="selId">
        <div
          class="fixed inset-0 z-40 bg-black/50"
          aria-hidden="true"
          @click="close"
        />
        <DevErrorDrawer
          :id="selId"
          :live="liveLabel"
          :fresh="groups.find(g => g.id === selId)?.fresh ?? false"
          @close="close"
          @changed="onChanged"
        />
      </template>
    </Teleport>
  </PortalPage>
</template>
