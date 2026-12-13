<script setup lang="ts">
/*
 * Adminpanel › Missionen › Einstellungen (mit „Alle Missionen verwalten“): allgemeine Einstellungen zu Missionen.
 * - Standardzeiten von 1st und 2nd UP relativ zum Missionsbeginn (Tage, Stunden, Minuten vorher). Gilt für neue
 *   Missionen und wenn Datum oder Beginn einer Mission geändert werden; bestehende UPs bleiben stehen.
 * - Slot-Rotation gegen Dauerbesetzung (eigene Karte mit eigenem Speichern, MissionRotationRules).
 * - Slots ab Missionsbeginn sperren: kein Slotten, Übernehmen oder Austragen mehr. Ja/Später/Nein geht weiter,
 *   ein Nein nimmt den Slot dann nicht mehr weg. Die Leitung kann im Zeus-Modus weiter einteilen.
 * - Missionsvorplanung (WUN-49): bis wann im Kalender 02.3 vorgeplant werden darf (eigene Karte, ändern nur Superuser).
 * - Missionsende (Wunsch thehairy 09.12.2026): Standard beendet die Leitung die Mission („Mission beenden“); wahlweise
 *   schließt das Portal sie automatisch ab, X Stunden/Minuten nach dem geplanten Ende.
 */
import { AUTO_CLOSE_MAX_MINUTES, DEFAULT_MISSION_SETTINGS, defaultUps, type MissionSettings, offsetText, splitMinutes, toBerlin, UP_OFFSET_MAX_MINUTES } from '@eudef/domain'
import { apiError } from '~/utils/format'

definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Missions-Einstellungen · EUDEF', robots: 'noindex' })

const toast = useToast()
const { data, refresh, error } = await useFetch('/api/admin/mission-settings')

type Parts = { days: number, hours: number, minutes: number }
const up1 = reactive<Parts>(splitMinutes(DEFAULT_MISSION_SETTINGS.up1Before))
const up2 = reactive<Parts>(splitMinutes(DEFAULT_MISSION_SETTINGS.up2Before))
const lock = ref(DEFAULT_MISSION_SETTINGS.lockSlotsWhenRunning)
const autoClose = ref(DEFAULT_MISSION_SETTINGS.autoClose)
const after = reactive({ hours: Math.floor(DEFAULT_MISSION_SETTINGS.autoCloseAfter / 60), minutes: DEFAULT_MISSION_SETTINGS.autoCloseAfter % 60 })
watch(() => data.value?.settings, (st) => {
  if (!st) return
  autoClose.value = st.autoClose
  Object.assign(after, { hours: Math.floor(st.autoCloseAfter / 60), minutes: st.autoCloseAfter % 60 })
  Object.assign(up1, splitMinutes(st.up1Before))
  Object.assign(up2, splitMinutes(st.up2Before))
  lock.value = st.lockSlotsWhenRunning
}, { immediate: true })

const total = (p: Parts) => (Number(p.days) || 0) * 1440 + (Number(p.hours) || 0) * 60 + (Number(p.minutes) || 0)
const afterTotal = computed(() => (Number(after.hours) || 0) * 60 + (Number(after.minutes) || 0))
const form = computed<MissionSettings>(() => ({ up1Before: total(up1), up2Before: total(up2), lockSlotsWhenRunning: lock.value, autoClose: autoClose.value, autoCloseAfter: afterTotal.value }))
const afterText = computed(() => (afterTotal.value ? offsetText(afterTotal.value) : 'direkt'))
const problem = computed(() => {
  const f = form.value
  if (f.autoCloseAfter < 0 || f.autoCloseAfter > AUTO_CLOSE_MAX_MINUTES) return 'Automatisch abschließen: höchstens 24 Stunden nach dem geplanten Ende.'
  if (f.up1Before > UP_OFFSET_MAX_MINUTES || f.up2Before > UP_OFFSET_MAX_MINUTES) return 'Höchstens 30 Tage vor Beginn.'
  if (f.up2Before > f.up1Before) return 'Der 2nd UP muss nach dem 1st UP liegen (also kürzer vor Beginn).'
  return ''
})

/* Beispiel: nächster Samstag 20:00 Uhr */
const fmt = new Intl.DateTimeFormat('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit', timeZone: 'UTC' })
const pad = (x: number) => String(x).padStart(2, '0')
const when = (d: Date) => {
  const b = toBerlin(d)
  return `${fmt.format(new Date(Date.UTC(b.year, b.month - 1, b.day, 12)))} ${pad(b.hour)}:${pad(b.minute)}`
}
const example = computed(() => {
  const start = new Date('2027-01-09T19:00:00Z') // Sa 09.01.2027, 20:00 Uhr Berlin
  const u = defaultUps(start, form.value)
  return { start: when(start), up1: when(u.up1), up2: when(u.up2) }
})

const busy = ref(false)
async function save() {
  if (problem.value) return
  busy.value = true
  try {
    data.value = await $fetch('/api/admin/mission-settings', { method: 'POST', body: form.value })
    toast.add({ title: 'Einstellungen gespeichert', color: 'success' })
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
    await refresh()
  }
  finally {
    busy.value = false
  }
}

const UPS = [
  { key: 'up1', label: '1st UP', parts: up1 },
  { key: 'up2', label: '2nd UP', parts: up2 },
] as const
</script>

<template>
  <PortalPage title="Einstellungen">
    <EuCard
      v-if="error"
      class="p-6 text-ink-muted"
    >
      Nur mit „Alle Missionen verwalten“.
    </EuCard>
    <form
      v-else-if="data"
      class="flex flex-col gap-5"
      @submit.prevent="save"
    >
      <p class="m-0 max-w-[860px] text-[14px] text-ink-muted">
        Allgemeine Einstellungen für alle Missionen.
      </p>

      <EuCard data-testid="mission-settings-ups">
        <EuCardHead>
          <EuLabel>UP-ZEITEN</EuLabel>
          <EuChip
            size="s"
            variant="dim"
          >
            RELATIV ZUM BEGINN
          </EuChip>
        </EuCardHead>
        <div class="flex flex-col gap-4 px-5 py-4">
          <p class="m-0 max-w-[760px] text-[13px] text-ink-muted">
            So lange vor dem Missionsbeginn liegen 1st und 2nd UP. Gilt für neue Missionen und wenn Datum oder Beginn
            einer Mission geändert werden. Bestehende UPs bleiben, wie sie sind.
          </p>
          <div
            v-for="u in UPS"
            :key="u.key"
            class="flex flex-wrap items-end gap-3"
          >
            <EuLabel class="w-[72px] pb-3">
              {{ u.label }}
            </EuLabel>
            <EuField
              label="Tage"
              class="w-[96px]"
            >
              <EuInput
                v-model.number="u.parts.days"
                type="number"
                min="0"
                max="30"
                :data-testid="`${u.key}-days`"
              />
            </EuField>
            <EuField
              label="Stunden"
              class="w-[96px]"
            >
              <EuInput
                v-model.number="u.parts.hours"
                type="number"
                min="0"
                max="23"
                :data-testid="`${u.key}-hours`"
              />
            </EuField>
            <EuField
              label="Minuten"
              class="w-[96px]"
            >
              <EuInput
                v-model.number="u.parts.minutes"
                type="number"
                min="0"
                max="59"
                step="5"
                :data-testid="`${u.key}-minutes`"
              />
            </EuField>
            <span class="pb-3 text-[13px] text-ink-soft">{{ offsetText(total(u.parts)) }} vor Beginn</span>
          </div>
          <p
            class="m-0 font-mono text-[12px] text-ink-dim"
            data-testid="mission-settings-example"
          >
            Beispiel: Beginn {{ example.start }} → 1st UP {{ example.up1 }} · 2nd UP {{ example.up2 }}
          </p>
          <EuNotice
            v-if="problem"
            variant="danger"
          >
            {{ problem }}
          </EuNotice>
        </div>
      </EuCard>

      <EuCard data-testid="mission-settings-lock">
        <EuCardHead>
          <EuLabel>SLOTS WÄHREND DER MISSION</EuLabel>
          <EuChip
            size="s"
            :variant="data.settings.lockSlotsWhenRunning ? 'ok' : 'dim'"
          >
            {{ data.settings.lockSlotsWhenRunning ? 'Gesperrt' : 'Frei' }}
          </EuChip>
        </EuCardHead>
        <div class="flex flex-col gap-2 px-5 py-4">
          <EuCheckLabel
            v-model="lock"
            data-testid="mission-settings-lock-toggle"
          >
            Slots ab Missionsbeginn sperren
          </EuCheckLabel>
          <span class="pl-6 text-[12px] text-ink-dim">
            Kein Slotten, Übernehmen oder Austragen mehr, sobald die Mission läuft. Ja, Später und Nein gehen weiter,
            ein eingetragener Slot bleibt dabei stehen. Zeus und Leitung können im Zeus-Modus weiter einteilen.
          </span>
        </div>
      </EuCard>

      <EuCard data-testid="mission-settings-close">
        <EuCardHead>
          <EuLabel>MISSIONSENDE</EuLabel>
          <EuChip
            size="s"
            :variant="data.settings.autoClose ? 'ok' : 'dim'"
          >
            {{ data.settings.autoClose ? 'Automatisch' : 'Durch die Leitung' }}
          </EuChip>
        </EuCardHead>
        <div class="flex flex-col gap-3 px-5 py-4">
          <p class="m-0 max-w-[760px] text-[13px] text-ink-muted">
            Eine Mission läuft, bis die Leitung (Hauptzeus, Zeus, Missionsbauer oder „Alle Missionen verwalten“) sie mit
            „Mission beenden“ abschließt, auch über das geplante Ende hinaus. Erst dann öffnet der AAR, die Bingo-Runde
            endet und das Dashboard wechselt in die Nachbereitung. Auf der Missionsseite zählt eine Uhr bis zum geplanten
            Ende herunter und zeigt danach die Überziehung.
          </p>
          <EuCheckLabel
            v-model="autoClose"
            data-testid="mission-settings-autoclose"
          >
            Automatisch abschließen, wenn die Leitung es nicht tut
          </EuCheckLabel>
          <div
            v-if="autoClose"
            class="flex flex-wrap items-end gap-3 pl-6"
          >
            <EuField
              label="Stunden"
              class="w-[96px]"
            >
              <EuInput
                v-model.number="after.hours"
                type="number"
                min="0"
                max="24"
                data-testid="autoclose-hours"
              />
            </EuField>
            <EuField
              label="Minuten"
              class="w-[96px]"
            >
              <EuInput
                v-model.number="after.minutes"
                type="number"
                min="0"
                max="59"
                step="5"
                data-testid="autoclose-minutes"
              />
            </EuField>
            <span
              class="pb-3 text-[13px] text-ink-soft"
              data-testid="autoclose-text"
            >{{ afterText }} nach dem geplanten Ende</span>
          </div>
          <span
            v-if="autoClose"
            class="pl-6 text-[12px] text-ink-dim"
          >
            Das Ende im AAR bleibt dann das geplante. Beendet die Leitung vorher selbst, gilt ihre Uhrzeit.
          </span>
        </div>
      </EuCard>

      <div>
        <EuButton
          type="submit"
          variant="primary"
          :disabled="busy || !!problem"
          data-testid="mission-settings-save"
        >
          Speichern
        </EuButton>
      </div>
    </form>
    <MissionRotationRules
      v-if="data && !error"
      class="mt-5"
    />
    <MissionCalendarLimit
      v-if="data && !error"
      class="mt-5"
    />
  </PortalPage>
</template>
