<script setup lang="ts">
/*
 * Konto & Datenschutz (über „Eingeloggt als“, ZK-15), Markup aus Panel.dc.html („KONTO & DATENSCHUTZ“).
 * Auch für Entlassene erreichbar (ZK-13).
 * DSGVO-Bericht und Löschauftrag folgen mit Phase 8 (DS-03, DS-04).
 */
definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Konto & Datenschutz · EUDEF', robots: 'noindex' })

type Settings = { notifyMissions: boolean, notifySlot: boolean, notifyFeedback: boolean, notifyPromotion: boolean, accent: 'blue' | 'olive' | 'amber', slotView: 'tiles' | 'list' }

const { me, refresh: refreshMe } = useAuth()
const toast = useToast()
const { data, refresh } = await useFetch('/api/account')

const revoking = ref(false)
const revokeMsg = ref('')

const fmt = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', dateStyle: 'medium', timeStyle: 'short' })
const when = (value: string | Date | null | undefined) => (value ? `${fmt.format(new Date(value))} Uhr` : '–')
const day = (value: string | Date | null | undefined) => (value ? new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', dateStyle: 'medium' }).format(new Date(value)) : '–')

async function revokeOthers() {
  revoking.value = true
  try {
    const res = await $fetch('/api/account/sessions/revoke-others', { method: 'POST' })
    revokeMsg.value = res.revoked === 0
      ? 'Es gab keine anderen angemeldeten Geräte.'
      : `Auf ${res.revoked} ${res.revoked === 1 ? 'anderem Gerät' : 'anderen Geräten'} abgemeldet.`
    await refresh()
  }
  finally {
    revoking.value = false
  }
}

/* useFetch liefert eine flache Referenz: Einstellungen immer als Ganzes ersetzen */
function setSettings(settings: Settings) {
  if (data.value) data.value = { ...data.value, settings }
}

async function save(patch: Partial<Settings>) {
  if (!data.value) return
  const before = data.value.settings
  setSettings({ ...before, ...patch })
  try {
    setSettings(await $fetch('/api/account/settings', { method: 'PATCH', body: patch }))
    if ('accent' in patch) await refreshMe()
  }
  catch {
    setSettings(before)
    toast.add({ title: 'Speichern fehlgeschlagen.', color: 'error' })
  }
}

const notifications = [
  { key: 'notifyMissions', label: 'Neue Missionen', description: 'Wenn eine Mission veröffentlicht wird' },
  { key: 'notifySlot', label: 'Mein Slot', description: 'Änderungen an meinem Slot, Austragen, Übernahme' },
  { key: 'notifyFeedback', label: 'Feedback', description: 'Feedback-Erinnerung und Feedback an mich' },
  { key: 'notifyPromotion', label: 'Beförderung & Akte', description: 'Beförderungen, Sanktionen, Akteneinträge' },
] as const

const accents = [
  { value: 'blue', label: 'Blau', swatch: 'var(--accent-blue)' },
  { value: 'olive', label: 'Oliv', swatch: '#6B8E23' },
  { value: 'amber', label: 'Orange', swatch: '#D97706' },
] as const

const onStyle = 'border: 1px solid var(--accent); background: var(--accent-soft)'
const offStyle = 'border: 1px solid var(--line-strong); background: transparent'
const toggleStyle = (on: boolean) => (on
  ? 'background: var(--accent-soft); color: var(--accent-text); border: 1px solid var(--accent)'
  : 'background: transparent; color: var(--ink-muted); border: 1px solid var(--line-control)')

const slotViews = [
  { value: 'tiles', label: 'Kacheln' },
  { value: 'list', label: 'Liste' },
] as const

const discharged = computed(() => me.value?.state === 'discharged')
</script>

<template>
  <PortalPage
    title="Konto & Datenschutz"
    crumb="KONTO"
  >
    <div
      v-if="data"
      class="flex flex-col gap-5"
    >
      <p
        v-if="revokeMsg"
        role="status"
        class="eu-card text-ok-text text-[13px] m-0 py-2.5 px-3.5"
      >
        {{ revokeMsg }}
      </p>
      <div class="acc-top">
        <section
          aria-label="Discord-Verknüpfung"
          class="eu-card"
          data-testid="discord-link"
        >
          <div
            class="pt-card-head flex flex-wrap items-center gap-2 justify-between"
          >
            <span class="pt-label text-ink-dim">DISCORD-VERKNÜPFUNG</span>
          </div>
          <div
            class="text-[14px] flex flex-col gap-1.5 py-3.5 px-5"
          >
            <div><span class="text-ink-muted">Konto:&nbsp;</span>{{ data.discord?.name ?? 'nicht verbunden' }}</div>
            <div><span class="text-ink-muted">Discord-ID:&nbsp;</span><span class="font-mono text-[13px]">{{ data.discord?.id ?? '—' }}</span></div>
            <div><span class="text-ink-muted">Verbunden seit:&nbsp;</span>{{ data.discord ? day(data.discord.since) : '—' }}</div>
            <p
              class="text-ink-dim text-[12px] mx-0 mt-1.5 mb-0"
            >
              Das Portal nutzt Discord nur zur Anmeldung. Wir speichern Name, ID und deine Server-Rollen – keine Nachrichten und kein Passwort. Ändern kann die Verbindung nur die Verwaltung.
            </p>
            <div
              class="flex flex-col gap-1 mt-1.5"

              data-testid="sessions"
            >
              <span class="text-ink-muted text-[13px]">Angemeldet auf {{ data.sessions.length }} {{ data.sessions.length === 1 ? 'Gerät' : 'Geräten' }}:</span>
              <span
                v-for="(se, i) in data.sessions"
                :key="i"
                class="text-[13px]"
              >{{ se.device }}<span
                v-if="se.current"
                class="font-mono text-ok-text text-[10px]"
              > DIESES GERÄT</span><span class="font-mono text-ink-muted text-[11px]"> · zuletzt {{ when(se.lastSeenAt) }}</span></span>
            </div>
            <div>
              <button
                type="button"
                class="pt-control text-[13px] font-semibold min-h-9.5 py-0 px-3.5 bg-transparent cursor-pointer mt-1.5"
                :disabled="revoking"

                @click="revokeOthers"
              >
                Auf allen anderen Geräten abmelden
              </button>
            </div>
          </div>
        </section>

        <section
          aria-label="Anmelde-Protokoll"
          class="eu-card"
          data-testid="login-log"
        >
          <div
            class="pt-card-head flex flex-wrap items-center gap-2 justify-between"
          >
            <span class="pt-label text-ink-dim">ANMELDE-PROTOKOLL</span><span class="text-ink-muted text-[12px]">letzte Anmeldungen</span>
          </div>
          <ul
            class="m-0 list-none py-1.5 px-0"
          >
            <li
              v-for="(l, i) in data.logins"
              :key="i"
              class="text-[13px] flex items-center gap-2.5 justify-between py-1.75 px-5 border-b border-dashed border-b-surface-300"
            >
              <span
                class="flex flex-col min-w-0"
              ><span>{{ l.device }}</span><span class="font-mono text-ink-muted text-[11px]">{{ when(l.at) }}</span></span><span
                class="font-mono text-[12px] whitespace-nowrap"
              >{{ l.ip ?? '–' }}</span>
            </li>
          </ul>
          <p
            v-if="!data.logins.length"
            class="text-ink-dim text-[13px] m-0 px-5 pt-0 pb-2.5"
          >
            Noch keine Anmeldungen protokolliert.
          </p>
          <p
            class="text-ink-dim text-[12px] m-0 px-5 pt-0 pb-3.5"
          >
            IP-Adressen werden nur zur Absicherung deines Kontos gespeichert.
          </p>
        </section>

        <section
          v-if="!discharged"
          aria-label="Benachrichtigungen"
          class="eu-card"
          data-testid="notifications"
        >
          <div
            class="pt-card-head flex flex-wrap items-center gap-2 justify-between"
          >
            <span class="pt-label text-ink-dim">BENACHRICHTIGUNGEN · DISCORD-DM</span>
          </div>
          <div class="px-5 pt-2 pb-3.5">
            <div
              v-for="n in notifications"
              :key="n.key"
              class="flex items-center gap-3 justify-between py-2 px-0 border-b border-dashed border-b-surface-300"
            >
              <span class="flex flex-col"><span class="text-[14px]">{{ n.label }}</span><span class="text-ink-dim text-[12px]">{{ n.description }}</span></span>
              <button
                type="button"
                :aria-pressed="data.settings[n.key]"
                :aria-label="n.label"
                :style="`min-width: 58px; min-height: 32px; border-radius: 16px; font-size: 12px; font-weight: 600; cursor: pointer; ${toggleStyle(data.settings[n.key])}`"
                @click="save({ [n.key]: !data.settings[n.key] })"
              >
                {{ data.settings[n.key] ? 'An' : 'Aus' }}
              </button>
            </div>
            <p
              class="text-ink-dim text-[12px] mx-0 mt-2 mb-0"
            >
              Der Versand per Discord-DM kommt mit dem Discord-Bot; deine Auswahl gilt dann sofort.
            </p>
          </div>
        </section>

        <section
          v-if="!discharged"
          aria-label="Darstellung"
          class="eu-card"
          data-testid="appearance"
        >
          <div
            class="pt-card-head flex flex-wrap items-center gap-2 justify-between"
          >
            <span class="pt-label text-ink-dim">DARSTELLUNG</span>
          </div>
          <div
            class="flex flex-col py-3.5 px-5 gap-3.5"
          >
            <div>
              <div
                class="text-ink-muted text-[13px] mb-1.5"
              >
                Akzentfarbe
              </div>
              <div class="flex flex-wrap gap-2">
                <button
                  v-for="a in accents"
                  :key="a.value"
                  type="button"
                  :aria-pressed="data.settings.accent === a.value"
                  :style="`display: inline-flex; align-items: center; gap: 8px; min-height: 36px; padding: 0 12px; border-radius: 4px; color: var(--ink); font-size: 13px; cursor: pointer; ${data.settings.accent === a.value ? onStyle : offStyle}`"
                  @click="save({ accent: a.value })"
                >
                  <span
                    aria-hidden="true"
                    :style="`width: 12px; height: 12px; border-radius: 50%; background: ${a.swatch}`"
                  />{{ a.label }}
                </button>
              </div>
            </div>
            <div>
              <div
                class="text-ink-muted text-[13px] mb-1.5"
              >
                Slotliste standardmäßig als
              </div>
              <div class="flex gap-2">
                <button
                  v-for="v in slotViews"
                  :key="v.value"
                  type="button"
                  :aria-pressed="data.settings.slotView === v.value"
                  :style="`min-height: 36px; padding: 0 14px; border-radius: 4px; color: var(--ink); font-size: 13px; cursor: pointer; ${data.settings.slotView === v.value ? onStyle : offStyle}`"
                  @click="save({ slotView: v.value })"
                >
                  {{ v.label }}
                </button>
              </div>
            </div>
          </div>
        </section>
      </div>

      <div class="acc-bot">
        <section
          id="datenschutz"
          aria-label="Meine Daten (DSGVO-Auskunft)"
          class="eu-card"
        >
          <div
            class="pt-card-head flex flex-wrap items-center gap-2 justify-between"
          >
            <span class="pt-label text-ink-dim">MEINE DATEN · DSGVO-AUSKUNFT</span>
            <button
              class="min-h-9.5 py-0 px-3.5 rounded-md border-0 bg-accent text-bg text-[13px] font-semibold opacity-[0.5] cursor-not-allowed"
              type="button"
              disabled
              title="Kommt mit dem nächsten Ausbau des Portals"
            >
              Bericht erstellen
            </button>
          </div>
          <div
            class="flex flex-col gap-3 py-3.5 px-5"
          >
            <p class="text-ink-soft text-[13px] m-0">
              Der Bericht zeigt alle personenbezogenen Daten, die das Portal zu dir gespeichert hat bzw. verarbeitet: Konto und Anmeldungen (Discord, IP-Adressen), Stammdaten, Einsätze und Zeiten, Dienstakte, Sanktionen und Fehlen, Feedback, interne Notizen, Urlaub, Slotfreigaben, kommende Missionen (Rückmeldung, Slot, Kommentar), Beförderungen, Aufnahme, Datenschutz-Aufträge und Einstellungen.
            </p>
            <p class="text-ink-dim text-[12px] m-0">
              Bericht und Löschauftrag kommen mit dem nächsten Ausbau des Portals. Bis dahin kannst du Auskunft und Löschung formlos bei der Kompanieführung auf unserem Discord anfordern. <NuxtLink
                class="text-accent-text"
                to="/datenschutz"
              >Datenschutzerklärung</NuxtLink>
            </p>
          </div>
        </section>
        <section
          class="bg-surface-200 border border-[#3A2A2A] rounded-md"
          aria-label="Löschung meiner Daten"
        >
          <div
            class="pt-card-head flex flex-wrap items-center gap-2 justify-between"
          >
            <span
              class="pt-label text-danger-text"
            >LÖSCHUNG MEINER DATEN</span>
          </div>
          <div
            class="flex flex-col gap-3 py-3.5 px-5"
          >
            <p class="text-ink-soft text-[13px] m-0">
              Du kannst die Löschung deiner Daten beauftragen. Ein Superuser prüft und führt sie aus – spätestens innerhalb eines Monats. Gelöscht werden Konto, Discord-Verknüpfung, Anmelde-Protokoll, Dienstakte, Stunden, Freigaben, Sanktionen, Feedback an dich, Notizen und Einstellungen. In alten Besetzungen, AARs und abgegebenem Missionsfeedback steht danach nur noch „Gelöschtes Mitglied“, damit Statistiken der anderen stimmen. Danach ist das Portal für dich nicht mehr erreichbar.
            </p>
            <div>
              <button
                type="button"
                disabled
                title="Kommt mit dem nächsten Ausbau des Portals"
                class="text-danger-text text-[14px] font-semibold min-h-10 py-0 px-4 rounded-md border border-danger bg-transparent opacity-[0.5] cursor-not-allowed"
              >
                Löschung in Auftrag geben
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  </PortalPage>
</template>
