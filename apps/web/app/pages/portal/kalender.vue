<script setup lang="ts">
/*
 * 02.3 Kalender zur Missionsvorplanung (WUN-49, umgesetzt nach dem Mockup vom 13.12.2026):
 * - Monat (Raster mit KW), Liste wie das bisherige Blatt (KW als Spalte) und Statistik je Hauptzeus.
 * - Filter nach Missionstyp(en), gilt für alle drei Ansichten; ausgeblendete Termine bleiben als „N ausgeblendet“ sichtbar.
 * - Mit „Missionen erstellen“ vorplanen (Antrag), mit „Missionsvorplanung“ sofort genehmigt, dazu Sperrtage und
 *   „Offene Anträge“ rechts. Eigene kommende Einträge lassen sich im Monat auf einen anderen Tag ziehen: frei → verschieben,
 *   genau ein genehmigter Eintrag im Weg → tauschen.
 * - ?eintrag=<id> öffnet einen Eintrag (Links aus den Benachrichtigungen).
 */
import { EVENT_TYPES, type EventType, LIVE_POLL_SLOW_MS } from '@eudef/domain'
import { apiError } from '~/utils/format'
import { busyOf, type CalBlock, type CalData, type CalItem, calDay, isLiveItem, monthWeeks, MONTHS, rangeOf, shiftMonth, statusOf } from '~/utils/mission-calendar'

definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Kalender · EUDEF', robots: 'noindex' })

const route = useRoute()
const router = useRouter()
const toast = useToast()
const { me } = useAuth()
const myId = computed(() => (me.value && 'member' in me.value ? me.value.member?.id ?? null : null))

const { data, refresh } = await useFetch<CalData>('/api/mission-calendar')
type Drawer = { kind: 'entry', key: string } | { kind: 'form', key: string | null, day: string | null } | { kind: 'block', block: CalBlock | null, day: string | null } | null
const drawer = ref<Drawer>(null)
useLiveRefresh(['missions', 'portal'], () => refresh(), { interval: LIVE_POLL_SLOW_MS, paused: () => drawer.value?.kind === 'form' || drawer.value?.kind === 'block' })

type View = 'month' | 'list' | 'stats'
const view = ref<View>('month')
const month = ref((data.value?.today ?? new Date().toISOString()).slice(0, 7))
const showCancelled = ref(false)
const types = ref<EventType[]>([])

const today = computed(() => data.value?.today ?? '')
const can = computed(() => data.value?.can ?? { plan: false, request: false, superuser: false, training: false, drill: false })
const typeOn = (t: EventType) => !types.value.length || types.value.includes(t)
function toggleType(t: EventType | null) {
  if (!t) types.value = []
  else types.value = types.value.includes(t) ? types.value.filter(x => x !== t) : [...types.value, t]
}

/* Sichtbar: Kommendes Abgesagtes/Abgelehntes nur mit „Abgesagte zeigen“; Vergangenes Abgesagtes zählt als „nicht durchgeführt“ */
const baseItems = computed(() => (data.value?.items ?? []).filter((i) => {
  if (i.past) return true
  if (i.status === 'cancelled' || i.status === 'rejected' || i.mission?.status === 'cancelled') return showCancelled.value || (i.status === 'rejected' && i.mine)
  return true
}))
const shownItems = computed(() => baseItems.value.filter(i => i.masked || typeOn(i.type)))
const hidden = computed(() => {
  const h: Record<string, number> = {}
  for (const i of baseItems.value) if (!i.masked && !typeOn(i.type) && isLiveItem(i)) h[i.day] = (h[i.day] ?? 0) + 1
  return h
})
const statItems = computed(() => (data.value?.stats ?? []).filter(s => typeOn(s.type)))
const weeks = computed(() => monthWeeks(month.value))
const monthLabel = computed(() => `${MONTHS[Number(month.value.slice(5, 7)) - 1]} ${month.value.slice(0, 4)}`)

const pending = computed(() => (data.value?.items ?? []).filter(i => !i.masked && (i.can.decide || i.can.decideChange)))
const mine = computed(() => (data.value?.items ?? []).filter(i => i.mine && i.planId && !i.past && i.day >= today.value && (i.status === 'pending' || i.status === 'approved' || i.status === 'rejected')))

const openItem = computed(() => {
  const d = drawer.value
  return d?.kind === 'entry' ? data.value?.items.find(i => i.key === d.key) ?? null : null
})
const formItem = computed(() => {
  const d = drawer.value
  return d?.kind === 'form' && d.key ? data.value?.items.find(i => i.key === d.key) ?? null : null
})

function open(i: CalItem) {
  drawer.value = { kind: 'entry', key: i.key }
  if (i.planId) router.replace({ query: { ...route.query, eintrag: String(i.planId) } })
}
function close() {
  drawer.value = null
  if (route.query.eintrag) {
    const { eintrag: _, ...q } = route.query
    router.replace({ query: q })
  }
}
function add(day: string | null) {
  drawer.value = { kind: 'form', key: null, day }
}
async function changed() {
  await refresh()
}
async function saved(id: number | null) {
  await refresh()
  const it = id ? data.value?.items.find(i => i.planId === id) : null
  if (it) open(it)
  else drawer.value = null
}

/* Ziehen im Monat: frei → verschieben (Uhrzeit bleibt), genau ein genehmigter Eintrag ohne Mission im Weg → tauschen */
async function onDrop(key: string, day: string) {
  const it = data.value?.items.find(i => i.key === key)
  if (!it?.planId || !it.can.move || day === it.day) return
  const r = rangeOf(day, it.start, it.end)
  if (!r) return
  const hits = busyOf(data.value!.items).filter(o => o.planId !== it.planId && o.range[0] < r[1] && r[0] < o.range[1])
  try {
    if (!hits.length) {
      await $fetch(`/api/mission-calendar/${it.planId}`, { method: 'POST', body: { action: 'move', day, start: it.start, end: it.end } })
      toast.add({ title: it.can.moveNeedsApproval ? `Verschiebung auf ${calDay(day)} beantragt.` : `Verschoben auf ${calDay(day)} ${it.start}–${it.end}.`, color: 'success' })
    }
    else {
      const other = hits.length === 1 ? data.value!.items.find(i => i.key === hits[0]!.key) : null
      if (!other?.planId || other.status !== 'approved' || other.missionId || other.change || !it.can.swap) {
        toast.add({ title: `Überschneidung mit ${hits.map(h => h.label).join(', ')}.`, color: 'error' })
        return
      }
      await $fetch(`/api/mission-calendar/${it.planId}`, { method: 'POST', body: { action: 'swap', withId: other.planId } })
      toast.add({ title: it.can.moveNeedsApproval ? `Tausch mit „${other.title}“ beantragt.` : `Getauscht mit „${other.title}“.`, color: 'success' })
    }
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  await refresh()
}

/* ?eintrag=<id>: Monat des Eintrags zeigen und öffnen */
function fromQuery() {
  const id = Number(route.query.eintrag)
  const it = id ? data.value?.items.find(i => i.planId === id) : null
  if (!it) return
  month.value = it.day.slice(0, 7)
  view.value = 'month'
  drawer.value = { kind: 'entry', key: it.key }
}
onMounted(() => {
  // Handy: das Monatsraster ist zu eng, die Liste wie das Blatt liest sich besser
  if (window.innerWidth < 768) view.value = 'list'
  fromQuery()
})
watch(() => route.query.eintrag, (v, old) => v && v !== old && !openItem.value && fromQuery())

const VIEWS = computed(() => [
  { key: 'month' as const, label: 'Monat' },
  { key: 'list' as const, label: 'Liste' },
  ...(can.value.request ? [{ key: 'stats' as const, label: 'Statistik' }] : []),
])
const side = computed(() => view.value === 'month' && (pending.value.length > 0 || can.value.request))
</script>

<template>
  <PortalPage title="Kalender">
    <div
      v-if="data"
      class="flex flex-col gap-4"
      data-testid="cal-page"
    >
      <p class="m-0 max-w-[900px] text-[14px] text-ink-muted">
        Vorplanung der Missionen bis <b
          class="text-ink"
          data-testid="cal-until"
        >{{ calDay(data.until) }}</b>.
        <template v-if="can.request">
          Trag eine Mission ein, bevor du sie baust. {{ can.plan ? 'Mit „Missionsvorplanung“ ist sie sofort genehmigt.' : 'Die Vorplanung genehmigt sie, bis dahin ist die Zeit für dich reserviert.' }}
        </template>
        <template v-else>
          Hier siehst du, welche Missionen geplant sind.
        </template>
      </p>
      <EuNotice
        v-if="can.superuser && !data.untilSet"
        variant="warn"
      >
        Noch keine Freigabegrenze eingestellt: Bis dahin gilt „90 Tage ab heute“. Einstellen unter
        <NuxtLink
          to="/portal/admin/einstellungen"
          class="text-warn-text underline"
        >Missionen › Einstellungen</NuxtLink>.
      </EuNotice>

      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="flex flex-wrap items-center gap-2">
          <template v-if="view === 'month'">
            <EuButton
              size="icon"
              aria-label="Vorheriger Monat"
              data-testid="cal-prev"
              @click="month = shiftMonth(month, -1)"
            >
              <EuGlyph name="chevron-left" />
            </EuButton>
            <EuButton
              size="icon"
              aria-label="Nächster Monat"
              data-testid="cal-next"
              @click="month = shiftMonth(month, 1)"
            >
              <EuGlyph name="chevron-right" />
            </EuButton>
            <EuButton
              variant="ghost"
              @click="month = today.slice(0, 7)"
            >
              Heute
            </EuButton>
            <span
              class="min-w-[200px] font-display text-[24px] font-bold uppercase"
              data-testid="cal-month-label"
            >{{ monthLabel }}</span>
          </template>
        </div>
        <div class="flex flex-wrap items-center gap-3">
          <div
            class="inline-flex overflow-hidden rounded-md border border-line-control"
            role="group"
            aria-label="Ansicht"
          >
            <button
              v-for="v in VIEWS"
              :key="v.key"
              type="button"
              class="min-h-10 cursor-pointer border-0 border-r border-line bg-bg px-3.5 text-[13px] font-semibold text-ink-muted last:border-r-0 aria-pressed:bg-accent-soft aria-pressed:text-accent-text"
              :aria-pressed="view === v.key"
              :data-testid="`cal-view-${v.key}`"
              @click="view = v.key"
            >
              {{ v.label }}
            </button>
          </div>
          <EuCheckLabel
            v-if="view !== 'stats'"
            v-model="showCancelled"
            data-testid="cal-show-cancelled"
          >
            Abgesagte zeigen
          </EuCheckLabel>
          <EuButton
            v-if="can.plan"
            data-testid="cal-add-block"
            @click="drawer = { kind: 'block', block: null, day: null }"
          >
            + Sperrtag
          </EuButton>
          <EuButton
            v-if="can.request"
            variant="primary"
            data-testid="cal-add"
            @click="add(null)"
          >
            + Mission vorplanen
          </EuButton>
        </div>
      </div>

      <div
        class="flex flex-wrap items-center gap-2"
        role="group"
        aria-label="Missionstyp"
      >
        <span class="text-[13px] text-ink-muted">Missionstyp</span>
        <button
          type="button"
          class="min-h-8 cursor-pointer rounded-sm border border-line-strong bg-transparent px-2.5 font-mono text-[11px] tracking-[0.1em] text-ink-muted uppercase aria-pressed:border-accent aria-pressed:bg-accent-soft aria-pressed:text-ink"
          :aria-pressed="!types.length"
          data-testid="cal-type-all"
          @click="toggleType(null)"
        >
          Alle
        </button>
        <button
          v-for="t in EVENT_TYPES"
          :key="t.key"
          type="button"
          class="min-h-8 cursor-pointer rounded-sm border border-l-3 border-line-strong border-l-(--c) bg-transparent px-2.5 font-mono text-[11px] tracking-[0.1em] text-ink-muted uppercase aria-pressed:border-(--c) aria-pressed:bg-accent-soft aria-pressed:text-ink"
          :style="{ '--c': t.color }"
          :aria-pressed="types.includes(t.key)"
          :data-testid="`cal-type-${t.key}`"
          @click="toggleType(t.key)"
        >
          {{ t.label }}
        </button>
        <span class="text-[12px] text-ink-dim">Mehrfachauswahl; gilt für Monat, Liste und Statistik.</span>
      </div>

      <div
        class="grid items-start gap-5"
        :class="side ? 'grid-cols-[minmax(0,1fr)_320px] max-xl:grid-cols-1' : 'grid-cols-1'"
      >
        <CalendarMonth
          v-if="view === 'month'"
          :month="month"
          :weeks="weeks"
          :items="shownItems"
          :hidden="hidden"
          :blocks="data.blocks"
          :today="data.today"
          :until="data.until"
          :can-add="can.request"
          :can-block="can.plan"
          @open="open"
          @block="(b: CalBlock) => can.plan && (drawer = { kind: 'block', block: b, day: null })"
          @add="add"
          @drop="onDrop"
        />
        <CalendarList
          v-else-if="view === 'list'"
          :items="shownItems"
          :hidden="hidden"
          :blocks="data.blocks"
          :today="data.today"
          :until="data.until"
          :can-add="can.request"
          @open="open"
          @add="add"
        />
        <CalendarStats
          v-else
          :items="statItems"
          :today="data.today"
        />

        <aside
          v-if="side"
          class="flex flex-col gap-4"
        >
          <EuCard
            v-if="can.plan"
            data-testid="cal-pending"
          >
            <EuCardHead>
              <EuLabel>Offene Anträge</EuLabel>
              <EuChip
                size="s"
                :variant="pending.length ? 'pending' : 'dim'"
              >
                {{ pending.length }}
              </EuChip>
            </EuCardHead>
            <div class="flex flex-col px-5 py-1">
              <p
                v-if="!pending.length"
                class="my-3 text-[13px] text-ink-muted"
              >
                Nichts offen.
              </p>
              <button
                v-for="p in pending"
                :key="p.key"
                type="button"
                class="flex cursor-pointer flex-col gap-1 border-0 border-b border-line bg-transparent py-3 text-left font-sans text-ink last:border-b-0"
                :data-testid="`cal-pending-${p.key}`"
                @click="open(p)"
              >
                <span class="flex items-center justify-between gap-2 font-mono text-[11.5px] text-ink-muted">{{ calDay(p.day) }}<EuChip
                  size="s"
                  :variant="statusOf(p, data.today).variant"
                >{{ statusOf(p, data.today).text }}</EuChip></span>
                <b class="text-[13.5px]">{{ p.title }}</b>
                <span class="text-[12.5px] text-ink-muted">{{ p.zeus?.name ?? '—' }} · {{ p.start }}–{{ p.end }} · {{ p.map }}</span>
              </button>
            </div>
          </EuCard>
          <EuCard
            v-if="can.request"
            data-testid="cal-mine"
          >
            <EuCardHead>
              <EuLabel>Meine Einträge</EuLabel>
            </EuCardHead>
            <div class="flex flex-col px-5 py-1">
              <p
                v-if="!mine.length"
                class="my-3 text-[13px] text-ink-muted"
              >
                Noch nichts vorgeplant. Klick im Monat auf einen Tag.
              </p>
              <button
                v-for="p in mine"
                :key="p.key"
                type="button"
                class="flex cursor-pointer flex-col gap-1 border-0 border-b border-line bg-transparent py-3 text-left font-sans text-ink last:border-b-0"
                @click="month = p.day.slice(0, 7); open(p)"
              >
                <span class="flex items-center justify-between gap-2 font-mono text-[11.5px] text-ink-muted">{{ calDay(p.day) }}<EuChip
                  size="s"
                  :variant="statusOf(p, data.today).variant"
                >{{ statusOf(p, data.today).text }}</EuChip></span>
                <b class="text-[13.5px]">{{ p.title }}</b>
              </button>
            </div>
          </EuCard>
        </aside>
      </div>
    </div>

    <CalendarEntryPanel
      v-if="data && openItem"
      :data="data"
      :item="openItem"
      @close="close"
      @changed="changed"
      @edit="drawer = { kind: 'form', key: openItem.key, day: null }"
    />
    <CalendarEntryForm
      v-if="data && drawer?.kind === 'form'"
      :key="drawer.key ?? `new-${drawer.day}`"
      :data="data"
      :item="formItem"
      :day="drawer.day"
      :me="myId"
      @close="drawer = formItem ? { kind: 'entry', key: formItem.key } : null"
      @saved="saved"
    />
    <CalendarBlockForm
      v-if="data && drawer?.kind === 'block'"
      :data="data"
      :block="drawer.block"
      :day="drawer.day"
      @close="drawer = null"
      @saved="drawer = null; refresh()"
    />
  </PortalPage>
</template>
