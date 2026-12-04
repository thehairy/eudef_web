<script setup lang="ts">
/*
 * 01 Dashboard, Markup aus Panel.dc.html („01 DASHBOARD“): Aufgaben-Karten je nach Recht, nächster Einsatz
 * mit Countdown, eigener Anmeldestatus und Mitgliederstatistik. Missionen, AAR und Ankündigungen
 * füllen sich mit den Phasen 5, 6 und 9; bis dahin zeigen die Karten ihren leeren Zustand.
 */
import { fmtDay, S } from '~/utils/format'

definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Dashboard · EUDEF', robots: 'noindex' })

const { data } = await useFetch('/api/members')
const { next, upcoming, tiles } = useNextMission()

const TYPE_LABEL: Record<string, string> = { main_event: 'HAUPTEVENT', off_duty: 'OFFDUTY', drill: 'MANÖVER', training: 'AUSBILDUNG' }
const dayFmt = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' })
const timeFmt = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit' })
const when = (v: string | Date) => `${dayFmt.format(new Date(v)).replace(',', '')} · ${timeFmt.format(new Date(v))}`

const candidates = computed(() => data.value?.work.onboard?.candidates ?? [])
const stats = computed(() => {
  const rows = data.value?.rows ?? []
  const count = (st: string) => rows.filter(r => r.status === st).length
  return [
    { label: 'AKTIVE MITGLIEDER', value: count('Aktiv'), sub: 'Hauptevent in den letzten 45 Tagen' },
    { label: 'MITGLIEDER GESAMT', value: rows.filter(r => r.status !== 'Entlassen').length, sub: `${count('Anwärter')} Anwärter · ${count('Urlaub')} im Urlaub` },
    { label: 'ANSTEHENDE EINSÄTZE', value: upcoming.value.length, sub: 'Anmeldung offen' },
    { label: 'GESLOTTET (NÄCHSTER)', value: next.value ? next.value.slots.taken : '–', sub: next.value?.title ?? 'kein Einsatz geplant' },
  ]
})
</script>

<template>
  <PortalPage title="Dashboard">
    <div class="flex flex-col gap-5">
      <section
        v-if="candidates.length"
        aria-label="Anwärter in Aufnahme"
        class="eu-card flex flex-col gap-2 px-5 pt-3 pb-3.5"

        data-testid="dash-candidates"
      >
        <div
          class="flex flex-wrap gap-2 justify-between"
        >
          <span class="pt-label text-ink-muted">ANWÄRTER IN AUFNAHME</span><span class="font-mono text-ink-muted text-[11px]">{{ candidates.length }} Anwärter</span>
        </div>
        <ul class="list-none m-0 p-0 flex flex-col gap-1.5">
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
            </NuxtLink><span class="text-ink-muted text-[12px]">seit {{ an.joinedOn ? fmtDay(an.joinedOn) : 'unbekannt' }} · Checkliste {{ an.done }} / {{ an.of }}</span><span :style="`margin-left: auto; font-family: var(--font-mono); font-size: 10px; padding: 2px 7px; border-radius: 2px; ${an.ready ? S.ok : S.warn}`">{{ an.ready ? 'bereit zur Übernahme' : 'in Aufnahme' }}</span>
          </li>
        </ul>
      </section>

      <div
        class="gap-5 grid grid-cols-[repeat(auto-fit,minmax(340px,1fr))]"
      >
        <section
          aria-label="Nächster Einsatz"
          class="eu-card flex flex-col"
          data-testid="next-mission"
        >
          <div
            class="pt-card-head flex flex-wrap items-center gap-2 justify-between"
          >
            <span class="pt-label text-ink-dim">NÄCHSTER EINSATZ</span>
            <span
              v-if="next"
              class="font-mono text-[11px] font-medium tracking-[0.1em] py-1 px-2 rounded-xs bg-accent text-bg"
            >{{ TYPE_LABEL[next.type] ?? next.type }}</span>
          </div>
          <div
            v-if="next"
            class="border-b border-line relative h-24 overflow-hidden [background:repeating-linear-gradient(135deg,var(--surface-300)_0_12px,var(--surface-200)_12px_24px)]"
          >
            <span
              class="pt-label text-ink absolute left-5 bottom-2.5 bg-[rgba(15,17,21,0.7)] py-0.75 px-2 rounded-xs"
            >{{ next.map || '–' }}</span>
          </div>
          <div
            class="flex flex-col p-5 gap-4.5"
          >
            <div v-if="next">
              <h2
                class="pt-display m-0 text-[34px] leading-[1]"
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
            <div
              class="flex flex-wrap gap-2.5"
              role="timer"
              aria-label="Countdown bis Missionsbeginn"
            >
              <div
                v-for="p in tiles"
                :key="p.l"
                class="min-w-19 py-2.5 px-3 border border-line rounded-md bg-bg text-center"
              >
                <div
                  class="font-mono font-medium text-[34px] leading-[1]"
                >
                  {{ p.v }}
                </div>
                <div
                  class="font-mono text-ink-dim text-[10px] mt-1.5 tracking-[0.14em]"
                >
                  {{ p.l }}
                </div>
              </div>
            </div>
            <div
              v-if="next"
              class="flex flex-wrap gap-2.5"
            >
              <NuxtLink
                class="inline-flex items-center min-h-11 py-0 px-4.5 rounded-md bg-accent text-bg font-semibold text-[14px] no-underline"
                :to="`/portal/missionen/${next.id}`"
              >
                Zum Briefing &amp; Slotten
              </NuxtLink>
              <NuxtLink
                to="/portal/modset"
                class="pt-btn-quiet text-ink text-[14px] items-center font-semibold inline-flex min-h-11 py-0 px-4.5 rounded-md no-underline"
              >
                Modset-Preset laden
              </NuxtLink>
            </div>
          </div>
        </section>

        <section
          aria-label="Dein Anmeldestatus"
          class="eu-card"
        >
          <div class="pt-card-head">
            <span class="pt-label text-ink-dim">DEIN ANMELDESTATUS</span>
          </div>
          <p
            class="text-ink-dim text-[13px] m-0 py-3.5 px-5"
          >
            Deine Anmeldungen und Slots erscheinen hier, sobald das Slotten im Portal läuft.
          </p>
        </section>
      </div>

      <div
        class="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-px bg-line border border-line rounded-md overflow-hidden"

        data-testid="dash-stats"
      >
        <div
          v-for="st in stats"
          :key="st.label"
          class="bg-surface-200 py-4.5 px-5"
        >
          <div class="pt-label text-ink-dim">
            {{ st.label }}
          </div>
          <div class="mt-1.5 font-display font-bold text-[36px] leading-[1]">
            {{ st.value }}
          </div>
          <div
            class="text-ink-muted text-[13px] mt-1"
          >
            {{ st.sub }}
          </div>
        </div>
      </div>
    </div>
  </PortalPage>
</template>
