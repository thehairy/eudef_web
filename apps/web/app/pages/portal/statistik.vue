<script setup lang="ts">
/*
 * 02.2 Statistik (bis 08.12.2026 Adminpanel › Missionen › AAR-Statistik, jetzt für alle Mitglieder): Missionsdauer
 * (Ø, Median, je Monat, Verteilung) und alle Events einer Art im Zeitraum mit Teilnehmern, Dauer, Abgaben und
 * Ø Mission; Verlauf jeder Frage mit „in Statistik“ (Skala, Prozent, Ja-Anteil) und Verteilung der Auswahlfragen.
 * Offduty zählt nur bei Fragen je Zeus. Keine Namen, nur Mittelwerte. Vertrauliche Fragen (Führungsbewertung) nur
 * mit „Feedback mit Namen einsehen“.
 */
import { AAR_SECTIONS, EVENT_TYPES, type EventType } from '@eudef/domain'

definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Statistik · EUDEF', robots: 'noindex' })

const RANGES = [
  { key: '3m', label: 'Letzte 3 Monate' },
  { key: '6m', label: 'Letzte 6 Monate' },
  { key: '12m', label: 'Letzte 12 Monate' },
  { key: 'all', label: 'Alles' },
] as const
type RangeKey = (typeof RANGES)[number]['key']

const route = useRoute()
const router = useRouter()
const type = ref<EventType>((EVENT_TYPES.find(e => e.key === route.query.art)?.key) ?? 'main_event')
const range = ref<RangeKey>((RANGES.find(r => r.key === route.query.zeitraum)?.key) ?? '12m')
watch([type, range], () => router.replace({ query: { ...route.query, art: type.value, zeitraum: range.value } }))

const { data, error, status } = await useFetch('/api/missions/stats', { query: { type, range }, key: 'mission-stats' })

const fmt = (n: number | null | undefined, unit = '') => (n == null ? '–' : `${n.toFixed(1).replace('.', ',').replace(/,0$/, '')}${unit}`)
const fmtDate = (d: string) => `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)}`
const unitText = (u: string) => (u === '/5' ? ' / 5' : ' %')

/** Fragen je Abschnitt in Bogen-Reihenfolge */
const sections = computed(() => AAR_SECTIONS.map(s => ({
  ...s,
  trends: (data.value?.trends ?? []).filter(t => t.section === s.key),
  choices: (data.value?.choices ?? []).filter(c => c.section === s.key),
})).filter(s => s.trends.length || s.choices.length))

/** Letzter Wert und Unterschied zum Event davor */
function last(t: { points: { value: number }[] }) {
  const p = t.points
  const now = p[p.length - 1]?.value ?? null
  const before = p.length > 1 ? p[p.length - 2]!.value : null
  const d = now != null && before != null ? Math.round((now - before) * 10) / 10 : null
  return { now, d }
}

const totals = computed(() => {
  const ev = data.value?.events ?? []
  const parts = ev.reduce((a, e) => a + e.participants, 0)
  const fb = ev.reduce((a, e) => a + e.feedback, 0)
  const rated = ev.filter(e => e.rating != null)
  return {
    events: ev.length,
    avgParts: ev.length ? parts / ev.length : null,
    quote: parts ? Math.min(100, (fb / parts) * 100) : null,
    rating: rated.length ? rated.reduce((a, e) => a + e.rating!, 0) / rated.length : null,
  }
})
const dur = computed(() => data.value?.durations)
const fmtH = (n: number | null | undefined) => (n == null ? '–' : `${fmt(n)} h`)
const bucketText = (b: { from: number, to: number | null }) => (b.to == null ? `ab ${b.from} h` : `${b.from}–${b.to} h`)
const bucketMax = computed(() => Math.max(1, ...(dur.value?.buckets ?? []).map(b => b.n)))
const showAllEvents = ref(false)
const eventRows = computed(() => (showAllEvents.value ? data.value?.events : data.value?.events.slice(0, 10)) ?? [])
</script>

<template>
  <PortalPage title="Statistik">
    <EuCard
      v-if="error"
      class="p-6 text-ink-muted"
    >
      Die Statistik konnte nicht geladen werden.
    </EuCard>
    <div
      v-else
      class="flex flex-col gap-5"
      data-testid="mission-stats"
    >
      <p class="m-0 max-w-275 text-[14px] text-ink-soft">
        Missionsdauer und Auswertung der Feedbackbögen über alle Events einer Art. Es zählen die Fragen, bei denen im
        Fragenkatalog „in Statistik“ an ist. Bei Offduty-Events zählt nur die Bewertung der Zeus. Namen erscheinen hier
        nicht.<template v-if="data && !data.seeRestricted">
          Die vertraulichen Fragen zur Führung sieht nur, wer „Feedback mit Namen einsehen“ hat.
        </template>
      </p>

      <!-- Filter -->
      <div class="flex flex-wrap items-center gap-x-5 gap-y-2">
        <div
          class="flex flex-wrap gap-1.5"
          role="group"
          aria-label="Eventart"
        >
          <EuButton
            v-for="e in EVENT_TYPES"
            :key="e.key"
            size="s"
            :aria-pressed="type === e.key"
            :data-testid="`stats-type-${e.key}`"
            @click="type = e.key"
          >
            {{ e.label }}
          </EuButton>
        </div>
        <EuInput
          v-model="range"
          as="select"
          aria-label="Zeitraum"
          class="w-48"
          data-testid="stats-range"
        >
          <option
            v-for="r in RANGES"
            :key="r.key"
            :value="r.key"
          >
            {{ r.label }}
          </option>
        </EuInput>
        <span
          v-if="status === 'pending'"
          class="text-[13px] text-ink-dim"
        >Lädt …</span>
      </div>

      <template v-if="data">
        <EuStats min="160px">
          <EuStat
            label="Events"
            :value="totals.events"
            data-testid="stats-events"
          />
          <EuStat
            label="Ø Teilnehmer"
            :value="fmt(totals.avgParts)"
          />
          <EuStat
            label="Abgabequote"
            :value="fmt(totals.quote, ' %')"
            sub="Bögen je Teilnehmer"
          />
          <EuStat
            :label="type === 'training' ? 'Ø Ausbildung' : 'Ø Mission'"
            :value="fmt(totals.rating)"
            sub="von 5"
            data-testid="stats-rating"
          />
        </EuStats>

        <!-- Missionsdauer -->
        <section
          class="flex flex-col gap-3"
          data-testid="stats-duration"
        >
          <EuLabel>MISSIONSDAUER</EuLabel>
          <EuCard
            v-if="!dur?.n"
            class="px-5 py-4 text-ink-dim"
          >
            Keine Einsätze mit Dauer in diesem Zeitraum.
          </EuCard>
          <template v-else>
            <EuStats min="160px">
              <EuStat
                label="Ø Dauer"
                :value="fmtH(dur.avg)"
                :sub="`${dur.n} ${dur.n === 1 ? 'Einsatz' : 'Einsätze'}`"
                data-testid="stats-duration-avg"
              />
              <EuStat
                label="Median"
                :value="fmtH(dur.median)"
                sub="die Hälfte dauert kürzer"
              />
              <EuStat
                label="Kürzester"
                :value="fmtH(dur.shortest?.hours)"
              >
                <template
                  v-if="dur.shortest"
                  #sub
                >
                  <NuxtLink
                    :to="`/portal/einsaetze/${dur.shortest.operationId}`"
                    class="block truncate text-ink-muted no-underline hover:underline"
                    :title="dur.shortest.title"
                  >
                    {{ fmtDate(dur.shortest.date) }} · {{ dur.shortest.title }}
                  </NuxtLink>
                </template>
              </EuStat>
              <EuStat
                label="Längster"
                :value="fmtH(dur.longest?.hours)"
              >
                <template
                  v-if="dur.longest"
                  #sub
                >
                  <NuxtLink
                    :to="`/portal/einsaetze/${dur.longest.operationId}`"
                    class="block truncate text-ink-muted no-underline hover:underline"
                    :title="dur.longest.title"
                  >
                    {{ fmtDate(dur.longest.date) }} · {{ dur.longest.title }}
                  </NuxtLink>
                </template>
              </EuStat>
            </EuStats>
            <div class="grid grid-cols-[minmax(0,1fr)] gap-3 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
              <EuCard class="p-4">
                <div class="mb-2">
                  <div class="font-semibold">
                    Ø Dauer je Monat
                  </div>
                  <div class="font-mono text-[11px] text-ink-dim">
                    Stunden · gestrichelt: Ø im Zeitraum
                  </div>
                </div>
                <EventDurationChart
                  :months="dur.months"
                  :avg="dur.avg"
                  testid="stats-duration-chart"
                />
              </EuCard>
              <EuCard
                class="p-4"
                data-testid="stats-duration-spread"
              >
                <div class="mb-3">
                  <div class="font-semibold">
                    Verteilung
                  </div>
                  <div class="font-mono text-[11px] text-ink-dim">
                    Einsätze nach Dauer
                  </div>
                </div>
                <ul class="m-0 flex list-none flex-col gap-2 p-0">
                  <li
                    v-for="b in dur.buckets"
                    :key="b.from"
                    class="grid grid-cols-[4.5rem_minmax(0,1fr)_4.5rem] items-center gap-3 text-[13px]"
                  >
                    <span class="font-mono">{{ bucketText(b) }}</span>
                    <span class="h-2.5 rounded-xs bg-surface-300">
                      <span
                        class="block h-full rounded-xs bg-accent"
                        :style="{ width: `${(b.n / bucketMax) * 100}%` }"
                      />
                    </span>
                    <span class="text-right font-mono text-ink-muted">{{ Math.round((b.n / dur.n) * 100) }} % · {{ b.n }}</span>
                  </li>
                </ul>
              </EuCard>
            </div>
          </template>
        </section>

        <!-- Events -->
        <EuCard data-testid="stats-event-list">
          <template #head>
            <EuLabel>EVENTS IM ZEITRAUM · {{ data.events.length }}</EuLabel>
          </template>
          <div
            v-if="data.events.length"
            class="overflow-x-auto"
          >
            <table class="w-full min-w-[640px] border-collapse text-[14px]">
              <thead>
                <tr class="text-left font-mono text-[11px] tracking-[0.08em] text-ink-dim">
                  <th class="py-2.5 pl-5 pr-3 font-medium">
                    DATUM
                  </th>
                  <th class="px-3 py-2.5 font-medium">
                    EVENT
                  </th>
                  <th class="px-3 py-2.5 text-right font-medium">
                    TEILNEHMER
                  </th>
                  <th class="px-3 py-2.5 text-right font-medium">
                    DAUER
                  </th>
                  <th class="px-3 py-2.5 text-right font-medium">
                    FEEDBACK
                  </th>
                  <th class="py-2.5 pl-3 pr-5 text-right font-medium">
                    {{ type === 'training' ? 'Ø AUSBILDUNG' : 'Ø MISSION' }}
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="e in eventRows"
                  :key="e.operationId"
                  class="border-t border-line"
                  data-testid="stats-event-row"
                >
                  <td class="whitespace-nowrap py-2 pl-5 pr-3 font-mono text-[12px] text-ink-muted">
                    {{ fmtDate(e.date) }}
                  </td>
                  <td class="px-3 py-2">
                    <NuxtLink
                      :to="`/portal/einsaetze/${e.operationId}`"
                      class="text-ink no-underline hover:underline"
                    >
                      <span
                        v-if="e.eventNo"
                        class="mr-1.5 font-mono text-[12px] text-ink-dim"
                      >#{{ e.eventNo }}</span>{{ e.title }}
                    </NuxtLink>
                  </td>
                  <td class="px-3 py-2 text-right font-mono">
                    {{ e.participants }}
                  </td>
                  <td class="px-3 py-2 text-right font-mono">
                    {{ e.hours == null ? '–' : `${fmt(e.hours)} h` }}
                  </td>
                  <td class="px-3 py-2 text-right font-mono">
                    {{ e.feedback }}
                  </td>
                  <td class="py-2 pl-3 pr-5 text-right font-mono">
                    {{ fmt(e.rating) }}
                  </td>
                </tr>
              </tbody>
            </table>
            <div
              v-if="data.events.length > 10"
              class="border-t border-line px-5 py-2.5"
            >
              <EuButton
                size="s"
                data-testid="stats-events-more"
                @click="showAllEvents = !showAllEvents"
              >
                {{ showAllEvents ? 'Weniger anzeigen' : `Alle ${data.events.length} anzeigen` }}
              </EuButton>
            </div>
          </div>
          <p
            v-else
            class="m-0 px-5 py-4 text-ink-dim"
          >
            Keine Events mit veröffentlichtem AAR in diesem Zeitraum.
          </p>
        </EuCard>

        <!-- Verlauf je Frage -->
        <section
          v-for="s in sections"
          :key="s.key"
          class="flex flex-col gap-3"
          :data-testid="`stats-section-${s.key}`"
        >
          <EuLabel>{{ s.label.toUpperCase() }}</EuLabel>
          <div class="grid grid-cols-[minmax(0,1fr)] gap-3 lg:grid-cols-2">
            <EuCard
              v-for="t in s.trends"
              :key="t.questionId"
              class="p-4"
              :data-testid="`stats-q-${t.key ?? t.questionId}`"
            >
              <div class="mb-2 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <div class="min-w-0">
                  <div class="font-semibold">
                    {{ t.label }}<span
                      v-if="t.type === 'yesno'"
                      class="font-normal text-ink-muted"
                    > · Anteil Ja</span>
                    <span
                      v-if="!t.active"
                      class="ml-1.5 text-[12px] font-normal text-ink-dim"
                    >(inaktiv)</span>
                  </div>
                  <div class="font-mono text-[11px] text-ink-dim">
                    Ø {{ fmt(t.overall) }}{{ unitText(t.unit) }} · {{ t.n }} Antworten · {{ t.points.length }} Events
                  </div>
                </div>
                <div class="text-right">
                  <span
                    class="font-display text-[24px] font-semibold"
                    :data-testid="`stats-last-${t.key ?? t.questionId}`"
                  >{{ fmt(last(t).now) }}</span>
                  <span class="text-[13px] text-ink-muted">{{ unitText(t.unit) }}</span>
                  <div
                    v-if="last(t).d != null"
                    class="text-[12px]"
                  >
                    <span
                      v-if="last(t).d === 0"
                      class="text-ink-muted"
                    >gleich wie Event davor</span>
                    <template v-else>
                      <EuGlyph
                        :name="last(t).d! > 0 ? 'chevron-up' : 'chevron-down'"
                        :class="last(t).d! > 0 ? 'text-ok-text' : 'text-danger-text'"
                      />
                      <span class="text-ink-muted"> {{ last(t).d! > 0 ? '+' : '−' }}{{ fmt(Math.abs(last(t).d!)) }} ggü. Event davor</span>
                    </template>
                  </div>
                </div>
              </div>
              <EventTrendChart
                :points="t.points"
                :unit="t.unit"
                :label="t.label"
                :testid="`stats-chart-${t.key ?? t.questionId}`"
              />
            </EuCard>
            <EuCard
              v-for="c in s.choices"
              :key="c.questionId"
              class="p-4"
              :data-testid="`stats-q-${c.key ?? c.questionId}`"
            >
              <div class="mb-3">
                <div class="font-semibold">
                  {{ c.label }}
                  <span
                    v-if="!c.active"
                    class="ml-1.5 text-[12px] font-normal text-ink-dim"
                  >(inaktiv)</span>
                </div>
                <div class="font-mono text-[11px] text-ink-dim">
                  {{ c.n }} Antworten · {{ c.events }} Events
                </div>
              </div>
              <ul class="m-0 flex list-none flex-col gap-2 p-0">
                <li
                  v-for="o in c.options"
                  :key="o.label"
                  class="grid grid-cols-[minmax(0,9rem)_minmax(0,1fr)_4.5rem] items-center gap-3 text-[13px]"
                >
                  <span class="truncate">{{ o.label }}</span>
                  <span class="h-2.5 rounded-xs bg-surface-300">
                    <span
                      class="block h-full rounded-xs bg-accent"
                      :style="{ width: `${c.n ? (o.n / c.n) * 100 : 0}%` }"
                    />
                  </span>
                  <span class="text-right font-mono text-ink-muted">{{ c.n ? Math.round((o.n / c.n) * 100) : 0 }} % · {{ o.n }}</span>
                </li>
              </ul>
            </EuCard>
          </div>
        </section>
        <p
          v-if="data.events.length && !sections.length"
          class="m-0 text-ink-dim"
        >
          Zu diesen Events gibt es noch keine Antworten auf Fragen mit „in Statistik“.
        </p>
      </template>
    </div>
  </PortalPage>
</template>
