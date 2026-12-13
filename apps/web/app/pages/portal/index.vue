<script setup lang="ts">
/*
 * 01 Dashboard als Zeitachse (Mockup D, Entscheidung 07.12.2026): oben gedämpft der Rückblick seit dem letzten
 * Besuch mit letztem Einsatz (DB-04) und Mitgliederzahlen (DB-03), in der Mitte hervorgehoben „Jetzt“ (je nach
 * Moment Bereitschaft, laufender Einsatz oder Nachbereitung, dazu „Wartet auf dich“ und „Wer ist da“), unten
 * „Kommt noch“ mit Wochenstreifen, nächstem Einsatz samt Countdown (DB-01, DB-15) und Anmeldestatus (DB-02).
 * Die Missionsdaten laden jede Minute nach, damit neue Einsätze ohne Neuladen der Seite erscheinen.
 * „Wartet auf dich“ in der Reihenfolge der Demo: Pflicht-Feedback (DB-05), offene Genehmigungen (DB-08),
 * zurückgegebene Missionen (DB-07), Löschaufträge (DB-13), AAR fällig (DB-06), eigene wartende Missionen (DB-07),
 * wiederholtes Fehlen (DB-10), Anwärter (DB-11), Manöver-Abmeldungen (DB-09, DB-16), Beförderungen (DB-12, DB-17).
 * Neues Feedback an die Person steht oben, bis sie es als gelesen markiert; davor Rückfragen zu eigenen Tickets.
 * Jede Karte nur, wenn es etwas zu tun gibt und das Recht vorliegt (DB-14).
 */
import { fmtHours, LIVE_POLL_SLOW_MS } from '@eudef/domain'
import { fmtDay, fmtWhen } from '~/utils/format'

definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Dashboard · EUDEF', robots: 'noindex' })

const { data, refresh: refreshMembers } = await useFetch('/api/members')
const { next, upcoming } = useNextMission({ poll: 60_000, live: true })
const { data: todo, refresh: refreshTodo } = await useFetch('/api/aar/pending', { key: 'dash-aar' })
const { data: tasks, refresh: refreshTasks } = await useFetch('/api/dashboard', { key: 'dash-tasks' })
/* Live-Aktualisierung: „Wartet auf dich“, fällige AARs und „Jetzt“ laden nach, sobald im Portal etwas passiert
 * (Genehmigung, Feedback, Urlaub, Mission beendet …); die Mitgliederzahlen oben ändern sich selten (alle 5 Minuten) */
useLiveRefresh(['portal', 'missions'], () => Promise.all([refreshTasks(), refreshTodo()]), { interval: LIVE_POLL_SLOW_MS, fallbackMs: 120_000 })
useLiveRefresh([], () => refreshMembers(), { fallbackMs: 300_000 })
const left = (ms: number | null) => {
  if (ms == null) return ''
  const h = Math.floor(ms / 36e5)
  const m = Math.floor((ms % 36e5) / 6e4)
  return h ? `noch ${h} h ${m} min` : `noch ${m} min`
}
const aars = computed(() => todo.value?.aars ?? [])

/* Jahresrückblick (Pop-up): Hinweis in „Wartet auf dich“, solange die Leitung ihn freigegeben hat; ?rueckblick öffnet direkt */
const route = useRoute()
// Feature-Schalter (07): Rückblick oben und Jahresrückblick lassen sich je Stufe ausblenden
const recapOn = useFeature('dashboard.recap')
const reviewOn = useFeature('portal.year-review')
const { data: review } = await useFetch('/api/year-review', { key: 'dash-year-review', lazy: true, server: false, immediate: reviewOn.value })
/* Punkteshop: ohne Steam-Verknüpfung kennt das Arsenal den Rang nicht (Stufe 0, kein Kauf) → Hinweis mit Knopf */
const steamOn = useFeature('shop.arsenal')
const { data: steam } = await useFetch('/api/account/steam', { key: 'dash-steam', lazy: true, server: false, immediate: steamOn.value })
const reviewOpen = ref(false)
watch(review, (v) => {
  if (v && route.query.rueckblick !== undefined) reviewOpen.value = true
}, { immediate: true })
const reviewTeaser = computed(() => {
  const r = review.value?.review
  if (!r) return ''
  return `${r.totals.operations} ${r.totals.operations === 1 ? 'Einsatz' : 'Einsätze'}, ${fmtHours(r.totals.hours)}${r.comrades?.top[0] ? ' und ein Lieblingskamerad' : ''}. Sieh dir dein Jahr an.`
})

const candidates = computed(() => data.value?.work.onboard?.candidates ?? [])
/** Aufnahme-Liste ist standardmäßig eingeklappt, der Kopf zeigt Anzahl und wie viele bereit zur Übernahme sind */
const candidatesOpen = ref(false)
const readyCount = computed(() => candidates.value.filter(c => c.ready).length)
const stats = computed(() => {
  const rows = data.value?.rows ?? []
  const count = (st: string) => rows.filter(r => r.status === st).length
  return [
    { label: 'AKTIVE MITGLIEDER', value: count('Aktiv'), sub: 'Hauptevent in den letzten 45 Tagen' },
    { label: 'MITGLIEDER GESAMT', value: rows.filter(r => r.status !== 'Entlassen').length, sub: `${count('Anwärter')} Anwärter · ${count('Urlaub')} im Urlaub · ${count('Inaktiv')} inaktiv` },
    { label: 'ANSTEHENDE EINSÄTZE', value: upcoming.value.length, sub: 'Anmeldung offen' },
    { label: 'GESLOTTET (NÄCHSTER)', value: next.value ? next.value.slots.filled : '–', sub: next.value?.title ?? 'kein Einsatz geplant' },
  ]
})
</script>

<template>
  <PortalPage title="Dashboard">
    <div
      class="flex flex-col"
      data-testid="dash-timeline"
    >
      <DashboardRecap
        v-if="recapOn"
        :last-aar="tasks?.lastAar"
        :stats="stats"
      />
      <DashboardNow :aars="aars">
        <EuNotice
          v-if="review && reviewOn"
          variant="info"
          class="flex flex-wrap items-center gap-3.5 border-dashed"
          data-testid="dash-year-review"
        >
          <span class="font-mono text-[28px] font-medium leading-none text-accent-text">{{ review.review.year }}</span>
          <span class="flex-[1_1_220px] text-[14px]">
            <strong>Dein Jahr bei EUDEF ist da</strong>
            <span class="block text-[12px] text-ink-muted">{{ reviewTeaser }}</span>
          </span>
          <EuButton
            size="s"
            variant="primary"
            data-testid="dash-year-review-open"
            @click="reviewOpen = true"
          >
            Ansehen
          </EuButton>
        </EuNotice>
        <EuNotice
          v-for="f in todo?.feedback ?? []"
          :key="`fb-${f.operationId}`"
          variant="warn"
          class="flex flex-wrap items-center justify-between gap-3"
          data-testid="dash-feedback"
        >
          <span>
            <strong>Feedback ausstehend:</strong> {{ f.title }} ({{ fmtDay(f.date) }}).
            <template v-if="f.until">
              Bis {{ fmtWhen(f.until) }} abgeben für {{ f.percent }} %<template v-if="f.hours"> ({{ fmtHours(f.hours) }})</template>, danach {{ f.next ?? 0 }} %.
              Bis dahin wird deine Zeit zurückgehalten.
            </template>
            <template v-else-if="!f.required">
              Freiwillig, deine Zeit bekommst du so oder so.
            </template>
          </span>
          <EuButton
            size="s"
            variant="warn"
            :to="`/portal/einsaetze/${f.operationId}?feedback=1`"
          >
            Feedback geben
          </EuButton>
        </EuNotice>
        <EuNotice
          v-for="c in todo?.candidates ?? []"
          :key="`cand-${c.id}`"
          variant="info"
          class="flex flex-wrap items-center justify-between gap-3"
          data-testid="dash-candidate"
        >
          <span>
            <strong>Anwärter bewerten:</strong> {{ c.candidate }} bei {{ c.title }} ({{ fmtDay(c.date) }}).
          </span>
          <EuButton
            size="s"
            :to="`/portal/einsaetze/${c.operationId}?anwaerter=1`"
          >
            Bewerten
          </EuButton>
        </EuNotice>
        <EuNotice
          v-for="q in tasks?.ticketQuestions ?? []"
          :key="`tq-${q.id}`"
          variant="warn"
          class="flex flex-wrap items-center justify-between gap-3"
          data-testid="dash-ticket-question"
        >
          <span>
            <strong>Rückfrage zu deinem Ticket:</strong> {{ q.key }} „{{ q.title }}“.
          </span>
          <EuButton
            size="s"
            variant="warn"
            :to="`/portal/feedback#${q.key}`"
          >
            Antworten
          </EuButton>
        </EuNotice>
        <EuNotice
          v-if="steamOn && steam && !steam.link"
          variant="info"
          class="flex flex-wrap items-center justify-between gap-3"
          data-testid="dash-steam"
        >
          <span>
            <strong>Steam verknüpfen:</strong> Ohne Steam-Konto kennt das Arsenal deinen Rang nicht. Im Spiel giltst du
            dann als Stufe 0, und im Shop kannst du nichts kaufen.
          </span>
          <EuButton
            size="s"
            href="/auth/steam"
            data-testid="dash-steam-connect"
          >
            Mit Steam verknüpfen
          </EuButton>
        </EuNotice>
        <DashboardNewFeedback
          v-if="tasks"
          :items="tasks.feedback"
          @changed="refreshTasks()"
        />
        <DashboardMissionTasks
          v-if="tasks"
          :data="tasks"
          part="top"
        />
        <EuNotice
          v-for="a in todo?.aars ?? []"
          :key="`aar-${a.id}`"
          :variant="a.overdue ? 'danger' : 'warn'"
          class="flex flex-wrap items-center justify-between gap-3"
          data-testid="dash-aar"
        >
          <span>
            <strong>AAR ausstehend:</strong> {{ a.title }} ({{ a.typeLabel }}).
            <template v-if="a.deadline">
              {{ a.overdue ? `Frist seit ${fmtWhen(a.deadline)} überschritten – neue Missionen sind gesperrt, bis der AAR steht.` : `Frist ${fmtWhen(a.deadline)} · ${left(a.msLeft)}.` }}
            </template>
          </span>
          <EuButton
            size="s"
            :variant="a.overdue ? 'danger' : 'warn'"
            :to="`/portal/missionen/${a.id}?tab=aar`"
          >
            AAR schreiben
          </EuButton>
        </EuNotice>
        <DashboardMissionTasks
          v-if="tasks"
          :data="tasks"
          part="waiting"
        />
        <EuCard
          v-if="candidates.length"
          aria-label="Anwärter in Aufnahme"
          class="flex flex-col gap-2 px-5 pt-3 pb-3.5"

          data-testid="dash-candidates"
        >
          <button
            type="button"
            class="flex flex-wrap items-center gap-2 justify-between w-full bg-transparent border-0 p-0 text-left cursor-pointer"
            :aria-expanded="candidatesOpen"
            aria-controls="dash-candidates-list"
            data-testid="dash-candidates-toggle"
            @click="candidatesOpen = !candidatesOpen"
          >
            <EuLabel class="text-ink-muted flex items-center gap-1.5">
              <EuGlyph :name="candidatesOpen ? 'chevron-down' : 'chevron-right'" />ANWÄRTER IN AUFNAHME
            </EuLabel><span class="font-mono text-ink-muted text-[11px]">{{ candidates.length }} Anwärter<template v-if="readyCount"> · {{ readyCount }} bereit zur Übernahme</template></span>
          </button>
          <ul
            v-show="candidatesOpen"
            id="dash-candidates-list"
            class="list-none m-0 p-0 flex flex-col gap-1.5"
          >
            <li
              v-for="an in candidates"
              :key="an.id"
              class="flex flex-wrap items-center gap-y-1.5 gap-x-3 py-2 px-2.5 border border-line rounded-md bg-bg"
            >
              <NuxtLink
                :to="`/portal/mitglieder/${an.id}`"
                class="text-ink text-[14px] font-semibold no-underline"
              >
                {{ an.callsign }}
              </NuxtLink><span class="text-ink-muted text-[12px]">seit {{ an.joinedOn ? fmtDay(an.joinedOn) : 'unbekannt' }} · Checkliste {{ an.done }} / {{ an.of }}</span><EuChip
                size="s"
                class="ml-auto px-1.75 py-0.5"
                :variant="an.ready ? 'ok' : 'pending'"
              >
                {{ an.ready ? 'bereit zur Übernahme' : 'in Aufnahme' }}
              </EuChip>
            </li>
          </ul>
        </EuCard>
        <DashboardDrillAbsences
          v-if="tasks"
          :items="tasks.absences"
          @changed="refreshTasks()"
        />
        <SanctionAbsenceAlerts />
        <PromotionDashboardPanels />
        <!-- Wunschwand (WUN-51): Wunsch droppen + Gerade gewünscht -->
        <DashboardClanWishes />
        <!-- Feature-Schalter dashboard.tickets (07 Feature-Schalter); ohne Schalter unsichtbar -->
        <DashboardMyTickets />
        <!-- Spenden (Schalter shop.donations, Ort „Dashboard“ in den Spenden-Einstellungen) -->
        <ShopDonations place="dashboard" />
      </DashboardNow>
      <DashboardAhead :aars="aars" />
    </div>
    <YearReviewDialog
      v-if="review && reviewOn"
      v-model:open="reviewOpen"
      :payload="review"
    />
  </PortalPage>
</template>
