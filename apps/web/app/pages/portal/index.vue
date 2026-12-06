<script setup lang="ts">
/*
 * 01 Dashboard, Markup aus Panel.dc.html („01 DASHBOARD“): Aufgaben-Karten je nach Recht, nächster Einsatz
 * mit Kartenmotiv und Countdown, eigener Anmeldestatus je anstehender Mission und Mitgliederstatistik.
 * Die Missionsdaten laden jede Minute nach, damit neue Einsätze ohne Neuladen der Seite erscheinen.
 * Aufgaben-Karten in der Reihenfolge der Demo: Pflicht-Feedback (DB-05), offene Genehmigungen (DB-08),
 * zurückgegebene Missionen (DB-07), Löschaufträge (DB-13), AAR fällig (DB-06), eigene wartende Missionen (DB-07),
 * wiederholtes Fehlen (DB-10), Anwärter (DB-11), Manöver-Abmeldungen (DB-09, DB-16), Beförderungen (DB-12, DB-17).
 * Neues Feedback an die Person steht oben, bis sie es als gelesen markiert.
 * Jede Karte nur, wenn es etwas zu tun gibt und das Recht vorliegt (DB-14). Unten der letzte Einsatz mit AAR (DB-04).
 * Ankündigungen folgen mit Phase 9.
 */
import { fmtHours } from '@eudef/domain'
import { fmtDay, fmtWhen } from '~/utils/format'

definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Dashboard · EUDEF', robots: 'noindex' })

const { data } = await useFetch('/api/members')
const { next, upcoming, tiles } = useNextMission({ poll: 60_000 })
const { data: todo } = await useFetch('/api/aar/pending', { key: 'dash-aar' })
const { data: tasks, refresh: refreshTasks } = await useFetch('/api/dashboard', { key: 'dash-tasks' })
const left = (ms: number | null) => {
  if (ms == null) return ''
  const h = Math.floor(ms / 36e5)
  const m = Math.floor((ms % 36e5) / 6e4)
  return h ? `noch ${h} h ${m} min` : `noch ${m} min`
}

const dayFmt = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' })
const timeFmt = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit' })
const when = (v: string | Date) => `${dayFmt.format(new Date(v)).replace(',', '')} · ${timeFmt.format(new Date(v))}`

/** Eigener Status wie in der Demo: Rückmeldung, sonst „Ja“ mit Slot, sonst „Offen“ */
const SIGNUP_LABEL: Record<string, string> = { yes: 'Ja', later: 'Später', no: 'Nein', reserve: 'Reserve', leave: 'Urlaub' }
const myMissions = computed(() => upcoming.value.map(m => ({
  id: m.id,
  title: m.title,
  date: dayFmt.format(new Date(m.startsAt)).replace(',', ''),
  slot: m.mySlot || 'kein Slot',
  status: m.signup ? SIGNUP_LABEL[m.signup]! : m.mine ? 'Ja' : 'Offen',
})))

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
    <div class="flex flex-col gap-5">
      <EuNotice
        v-for="f in todo?.feedback ?? []"
        :key="`fb-${f.operationId}`"
        variant="warn"
        class="flex flex-wrap items-center justify-between gap-3"
        data-testid="dash-feedback"
      >
        <span>
          <strong>Feedback ausstehend:</strong> {{ f.title }} ({{ fmtDay(f.date) }}).
          <template v-if="f.hours">
            Deine {{ fmtHours(f.hours) }} Einsatzzeit werden bis dahin zurückgehalten.
          </template>
        </span>
        <EuButton
          size="s"
          variant="warn"
          :to="`/portal/einsaetze/${f.operationId}`"
        >
          Feedback geben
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
            <span aria-hidden="true">{{ candidatesOpen ? '▾' : '▸' }}</span>ANWÄRTER IN AUFNAHME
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
              class="text-ink text-[14px] font-bold no-underline"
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
      <div
        class="gap-5 grid grid-cols-[repeat(auto-fit,minmax(340px,1fr))]"
      >
        <EuCard
          aria-label="Nächster Einsatz"
          class="flex flex-col"
          data-testid="next-mission"
        >
          <EuCardHead>
            <EuLabel>NÄCHSTER EINSATZ</EuLabel>
            <span
              v-if="next"
              class="flex items-center gap-2"
            >
              <EuTypeChip :type="next.type" />
              <span
                v-if="next.eventNo"
                class="font-mono text-[12px] font-semibold text-ink-soft"
              >#{{ next.eventNo }}</span>
            </span>
          </EuCardHead>
          <div
            v-if="next"
            class="border-b border-line relative h-24 overflow-hidden"
          >
            <EuMapArt
              :name="next.map"
              :biome="next.biome"
              :image="next.image"
              :width="800"
              :height="160"
              class="h-24"
              data-testid="next-mission-art"
            />
            <EuLabel
              class="text-ink absolute left-5 bottom-2.5 bg-[rgba(15,17,21,0.7)] py-0.75 px-2 rounded-xs"
            >
              {{ next.map || '–' }}
            </EuLabel>
          </div>
          <div
            class="flex flex-col p-5 gap-4.5"
          >
            <div v-if="next">
              <h2
                class="font-display font-bold uppercase m-0 text-[34px] leading-[1]"
              >
                {{ next.title }}
              </h2>
              <p
                class="text-ink-muted text-[14px] mx-0 mt-1.5 mb-0"
              >
                {{ when(next.startsAt) }} · {{ next.map || '–' }} · Hauptzeus {{ next.zeus ?? '–' }}
              </p>
            </div>
            <p
              v-else
              class="text-ink-muted text-[14px] m-0"
            >
              Gerade ist keine Mission veröffentlicht.
            </p>
            <EuCountdown
              :tiles="tiles"
              role="timer"
              aria-label="Countdown bis Missionsbeginn"
            />
            <div
              v-if="next"
              class="flex flex-wrap gap-2.5"
            >
              <EuButton
                variant="primary"
                :to="`/portal/missionen/${next.id}`"
              >
                Zum Briefing &amp; Slotten
              </EuButton>
              <EuButton
                to="/portal/modset"
              >
                Modset-Preset laden
              </EuButton>
            </div>
          </div>
        </EuCard>

        <EuCard
          aria-label="Dein Anmeldestatus"
          data-testid="my-signups"
        >
          <EuCardHead>
            <EuLabel>DEIN ANMELDESTATUS</EuLabel>
          </EuCardHead>
          <ul
            v-if="myMissions.length"
            class="m-0 list-none p-0"
          >
            <li
              v-for="r in myMissions"
              :key="r.id"
              class="border-b border-line last:border-b-0"
            >
              <NuxtLink
                :to="`/portal/missionen/${r.id}`"
                class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 py-3.5 text-ink no-underline hover:bg-surface-300"
                :data-testid="`my-signup-${r.id}`"
              >
                <span class="flex min-w-0 flex-col">
                  <span class="font-semibold">{{ r.title }}</span>
                  <span class="font-mono text-[12px] text-ink-muted">{{ r.date }} · {{ r.slot }}</span>
                </span>
                <EuStatusChip :status="r.status" />
              </NuxtLink>
            </li>
          </ul>
          <p
            v-else
            class="text-ink-dim text-[13px] m-0 py-3.5 px-5"
          >
            Gerade steht keine Mission an.
          </p>
        </EuCard>

        <DashboardPortalPresence />
        <DashboardTeamspeakPresence />
      </div>

      <EuStats
        min="200px"
        data-testid="dash-stats"
      >
        <EuStat
          v-for="st in stats"
          :key="st.label"
          :label="st.label"
          :value="st.value"
          :sub="st.sub"
        />
      </EuStats>

      <EuCard
        v-if="tasks?.lastAar"
        aria-label="Letzter Einsatz"
        class="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 px-5 py-4"
        data-testid="dash-last-aar"
      >
        <div class="flex flex-col">
          <EuLabel class="text-ink-dim">
            LETZTER EINSATZ · AFTER ACTION REPORT
          </EuLabel>
          <span class="mt-1 font-semibold">{{ tasks.lastAar.title }}</span>
          <span class="text-[13px] text-ink-muted">{{ tasks.lastAar.date }} · {{ tasks.lastAar.map }} · {{ tasks.lastAar.count }} Teilnehmer</span>
        </div>
        <EuButton :to="`/portal/einsaetze/${tasks.lastAar.id}`">
          AAR öffnen →
        </EuButton>
      </EuCard>
    </div>
  </PortalPage>
</template>
