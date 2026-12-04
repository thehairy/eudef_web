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
    <div class="pt-col g-20">
      <section
        v-if="candidates.length"
        aria-label="Anwärter in Aufnahme"
        class="eu-card pt-col g-8"
        style="padding: 12px 20px 14px"
        data-testid="dash-candidates"
      >
        <div
          class="pt-wrap g-8"
          style="justify-content: space-between"
        >
          <span class="pt-label c-muted">ANWÄRTER IN AUFNAHME</span><span class="eu-mono c-muted t-11">{{ candidates.length }} Anwärter</span>
        </div>
        <ul class="pt-list pt-col g-6">
          <li
            v-for="an in candidates"
            :key="an.id"
            class="pt-wrap pt-center"
            style="gap: 6px 12px; padding: 8px 10px; border: 1px solid var(--line); border-radius: 4px; background: var(--bg)"
          >
            <NuxtLink
              :to="`/portal/mitglieder/${an.id}`"
              class="c-ink t-14"
              style="font-weight: 700; text-decoration: none"
            >
              {{ an.callsign }}
            </NuxtLink><span class="c-muted t-12">seit {{ an.joinedOn ? fmtDay(an.joinedOn) : 'unbekannt' }} · Checkliste {{ an.done }} / {{ an.of }}</span><span :style="`margin-left: auto; font-family: var(--font-mono); font-size: 10px; padding: 2px 7px; border-radius: 2px; ${an.ready ? S.ok : S.warn}`">{{ an.ready ? 'bereit zur Übernahme' : 'in Aufnahme' }}</span>
          </li>
        </ul>
      </section>

      <div
        class="g-20"
        style="display: grid; grid-template-columns: repeat(auto-fit, minmax(340px, 1fr))"
      >
        <section
          aria-label="Nächster Einsatz"
          class="eu-card pt-col"
          data-testid="next-mission"
        >
          <div
            class="pt-card-head pt-wrap pt-center g-8"
            style="justify-content: space-between"
          >
            <span class="pt-label c-dim">NÄCHSTER EINSATZ</span>
            <span
              v-if="next"
              style="font-family: var(--font-mono); font-size: 11px; font-weight: 500; letter-spacing: 0.1em; padding: 4px 8px; border-radius: 2px; background: var(--accent); color: var(--bg)"
            >{{ TYPE_LABEL[next.type] ?? next.type }}</span>
          </div>
          <div
            v-if="next"
            class="pt-divider"
            style="position: relative; height: 96px; overflow: hidden; background: repeating-linear-gradient(135deg, var(--surface-300) 0 12px, var(--surface-200) 12px 24px)"
          >
            <span
              class="pt-label c-ink"
              style="position: absolute; left: 20px; bottom: 10px; background: rgba(15,17,21,0.7); padding: 3px 8px; border-radius: 2px"
            >{{ next.map || '–' }}</span>
          </div>
          <div
            class="pt-col"
            style="padding: 20px; gap: 18px"
          >
            <div v-if="next">
              <h2
                class="pt-display m-0"
                style="font-size: 34px; line-height: 1"
              >
                {{ next.title }}
              </h2>
              <p
                class="c-muted t-14"
                style="margin: 6px 0 0"
              >
                {{ when(next.startsAt) }} · {{ next.map || '–' }} · Hauptzeus {{ next.zeus ?? '–' }}
              </p>
            </div>
            <p
              v-else
              class="c-muted t-14 m-0"
            >
              Gerade ist keine Mission veröffentlicht.
            </p>
            <div
              class="pt-wrap g-10"
              role="timer"
              aria-label="Countdown bis Missionsbeginn"
            >
              <div
                v-for="p in tiles"
                :key="p.l"
                style="min-width: 76px; padding: 10px 12px; border: 1px solid var(--line); border-radius: 4px; background: var(--bg); text-align: center"
              >
                <div
                  class="eu-mono fw-500"
                  style="font-size: 34px; line-height: 1"
                >
                  {{ p.v }}
                </div>
                <div
                  class="eu-mono c-dim t-10"
                  style="margin-top: 6px; letter-spacing: 0.14em"
                >
                  {{ p.l }}
                </div>
              </div>
            </div>
            <div
              v-if="next"
              class="pt-wrap g-10"
            >
              <NuxtLink
                :to="`/portal/missionen/${next.id}`"
                style="display: inline-flex; align-items: center; min-height: 44px; padding: 0 18px; border-radius: 4px; background: var(--accent); color: var(--bg); font-weight: 600; font-size: 14px; text-decoration: none"
              >
                Zum Briefing &amp; Slotten
              </NuxtLink>
              <NuxtLink
                to="/portal/modset"
                class="pt-btn-quiet c-ink t-14 pt-center fw-600"
                style="display: inline-flex; min-height: 44px; padding: 0 18px; border-radius: 4px; text-decoration: none"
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
            <span class="pt-label c-dim">DEIN ANMELDESTATUS</span>
          </div>
          <p
            class="c-dim t-13 m-0"
            style="padding: 14px 20px"
          >
            Deine Anmeldungen und Slots erscheinen hier, sobald das Slotten im Portal läuft.
          </p>
        </section>
      </div>

      <div
        style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 1px; background: var(--line); border: 1px solid var(--line); border-radius: 4px; overflow: hidden"
        data-testid="dash-stats"
      >
        <div
          v-for="st in stats"
          :key="st.label"
          style="background: var(--surface-200); padding: 18px 20px"
        >
          <div class="pt-label c-dim">
            {{ st.label }}
          </div>
          <div style="margin-top: 6px; font-family: var(--font-display); font-weight: 700; font-size: 36px; line-height: 1">
            {{ st.value }}
          </div>
          <div
            class="c-muted t-13"
            style="margin-top: 4px"
          >
            {{ st.sub }}
          </div>
        </div>
      </div>
    </div>
  </PortalPage>
</template>
