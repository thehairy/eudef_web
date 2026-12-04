<script setup lang="ts">
/*
 * Konto & Datenschutz (über „Eingeloggt als“, ZK-15). Auch für Entlassene erreichbar (ZK-13).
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
  { value: 'blue', label: 'Blau', swatch: 'bg-(--accent-blue)' },
  { value: 'olive', label: 'Oliv', swatch: 'bg-accent-olive' },
  { value: 'amber', label: 'Amber', swatch: 'bg-warn' },
] as const

const slotViews = [
  { value: 'tiles', label: 'Kacheln' },
  { value: 'list', label: 'Liste' },
] as const

const discharged = computed(() => me.value?.state === 'discharged')
</script>

<template>
  <div class="flex flex-col gap-6">
    <header>
      <p class="type-label text-ink-dim">
        EUDEF / KONTO
      </p>
      <h1 class="type-heading-l mt-1 uppercase">
        Konto &amp; Datenschutz
      </h1>
    </header>

    <div
      v-if="data"
      class="flex flex-wrap gap-6"
    >
      <!-- Discord-Verknüpfung -->
      <section
        class="flex min-w-0 flex-[1_1_360px] flex-col gap-3 rounded-md border border-line bg-surface-200 p-6"
        data-testid="discord-link"
      >
        <p class="type-label text-ink-dim">
          DISCORD-VERKNÜPFUNG
        </p>
        <dl
          v-if="data.discord"
          class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 type-body-s"
        >
          <dt class="text-ink-muted">
            Konto
          </dt>
          <dd class="font-mono">
            {{ data.discord.name }}
          </dd>
          <dt class="text-ink-muted">
            Discord-ID
          </dt>
          <dd class="font-mono">
            {{ data.discord.id }}
          </dd>
          <dt class="text-ink-muted">
            Verbunden seit
          </dt>
          <dd>{{ day(data.discord.since) }}</dd>
        </dl>
        <p class="type-body-s text-ink-muted">
          Das Portal nutzt Discord nur zur Anmeldung. Wir speichern Name, ID und ob du auf unserem Server die Mitglieder-Rolle hast –
          keine Nachrichten und kein Passwort. Ändern kann die Verbindung nur die Verwaltung.
        </p>
        <div class="flex flex-wrap items-center gap-3">
          <UButton
            variant="outline"
            color="neutral"
            :loading="revoking"
            label="Auf allen anderen Geräten abmelden"
            @click="revokeOthers"
          />
          <p
            v-if="revokeMsg"
            class="type-body-s text-ok-text"
            role="status"
          >
            {{ revokeMsg }}
          </p>
        </div>
      </section>

      <!-- Angemeldete Geräte -->
      <section
        class="flex min-w-0 flex-[1_1_360px] flex-col gap-3 rounded-md border border-line bg-surface-200 p-6"
        data-testid="sessions"
      >
        <p class="type-label text-ink-dim">
          ANGEMELDETE GERÄTE
        </p>
        <ul class="flex flex-col divide-y divide-line">
          <li
            v-for="(s, i) in data.sessions"
            :key="i"
            class="flex flex-wrap items-baseline gap-x-3 gap-y-1 py-2"
          >
            <span class="type-body-s font-semibold">{{ s.device }}</span>
            <span
              v-if="s.current"
              class="rounded-xs bg-accent-soft px-1.5 py-0.5 type-tag text-accent-text"
            >DIESES GERÄT</span>
            <span class="ml-auto type-caption text-ink-muted">zuletzt {{ when(s.lastSeenAt) }}</span>
          </li>
        </ul>
      </section>

      <!-- Anmelde-Protokoll -->
      <section
        class="flex min-w-0 flex-[1_1_100%] flex-col gap-3 rounded-md border border-line bg-surface-200 p-6"
        data-testid="login-log"
      >
        <p class="type-label text-ink-dim">
          ANMELDE-PROTOKOLL <span class="text-ink-muted">· letzte Anmeldungen</span>
        </p>
        <div class="overflow-x-auto">
          <table class="w-full type-body-s">
            <thead>
              <tr class="text-left type-label text-ink-dim">
                <th class="py-2 pr-4 font-normal">
                  Zeit
                </th>
                <th class="py-2 pr-4 font-normal">
                  Gerät
                </th>
                <th class="py-2 font-normal">
                  IP-Adresse
                </th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="(l, i) in data.logins"
                :key="i"
                class="border-t border-line"
              >
                <td class="py-2 pr-4 whitespace-nowrap">
                  {{ when(l.at) }}
                </td>
                <td class="py-2 pr-4">
                  {{ l.device }}
                </td>
                <td class="py-2 font-mono">
                  {{ l.ip ?? '–' }}
                </td>
              </tr>
              <tr v-if="data.logins.length === 0">
                <td
                  colspan="3"
                  class="py-2 text-ink-muted"
                >
                  Noch keine Anmeldungen protokolliert.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p class="type-caption text-ink-muted">
          IP-Adressen werden nur zur Absicherung deines Kontos gespeichert.
        </p>
      </section>

      <!-- Benachrichtigungen -->
      <section
        v-if="!discharged"
        class="flex min-w-0 flex-[1_1_360px] flex-col gap-4 rounded-md border border-line bg-surface-200 p-6"
        data-testid="notifications"
      >
        <p class="type-label text-ink-dim">
          BENACHRICHTIGUNGEN · DISCORD-DM
        </p>
        <USwitch
          v-for="n in notifications"
          :key="n.key"
          :model-value="data.settings[n.key]"
          :label="n.label"
          :description="n.description"
          @update:model-value="(v: boolean) => save({ [n.key]: v })"
        />
        <p class="type-caption text-ink-muted">
          Versand per Discord-DM folgt mit dem Discord-Bot; deine Auswahl gilt dann sofort.
        </p>
      </section>

      <!-- Darstellung -->
      <section
        v-if="!discharged"
        class="flex min-w-0 flex-[1_1_360px] flex-col gap-4 rounded-md border border-line bg-surface-200 p-6"
        data-testid="appearance"
      >
        <p class="type-label text-ink-dim">
          DARSTELLUNG
        </p>
        <fieldset class="flex flex-col gap-2">
          <legend class="type-body-s text-ink-soft">
            Akzentfarbe
          </legend>
          <div class="flex flex-wrap gap-2">
            <button
              v-for="a in accents"
              :key="a.value"
              type="button"
              class="flex min-h-(--control-m) items-center gap-2 rounded-md border px-3 type-body-s"
              :class="data.settings.accent === a.value ? 'border-accent bg-accent-soft text-ink' : 'border-line-control text-ink-soft hover:bg-surface-300'"
              :aria-pressed="data.settings.accent === a.value"
              @click="save({ accent: a.value })"
            >
              <span
                class="size-3 rounded-full"
                :class="a.swatch"
              />
              {{ a.label }}
            </button>
          </div>
        </fieldset>
        <fieldset class="flex flex-col gap-2">
          <legend class="type-body-s text-ink-soft">
            Slotliste standardmäßig als
          </legend>
          <div class="flex flex-wrap gap-2">
            <button
              v-for="v in slotViews"
              :key="v.value"
              type="button"
              class="flex min-h-(--control-m) items-center rounded-md border px-3 type-body-s"
              :class="data.settings.slotView === v.value ? 'border-accent bg-accent-soft text-ink' : 'border-line-control text-ink-soft hover:bg-surface-300'"
              :aria-pressed="data.settings.slotView === v.value"
              @click="save({ slotView: v.value })"
            >
              {{ v.label }}
            </button>
          </div>
        </fieldset>
      </section>

      <!-- DSGVO -->
      <section
        id="datenschutz"
        class="flex min-w-0 flex-[1_1_100%] flex-col gap-3 rounded-md border border-line bg-surface-200 p-6"
      >
        <p class="type-label text-ink-dim">
          MEINE DATEN · DSGVO-AUSKUNFT
        </p>
        <p class="type-body-s text-ink-soft">
          Der Bericht mit allen personenbezogenen Daten, die das Portal zu dir speichert, und der Löschauftrag kommen mit dem nächsten
          Ausbau des Portals. Bis dahin kannst du Auskunft und Löschung formlos bei der Kompanieführung auf unserem Discord anfordern.
        </p>
        <NuxtLink
          to="/datenschutz"
          class="type-body-s text-accent-text underline"
        >
          Datenschutzerklärung
        </NuxtLink>
      </section>
    </div>
  </div>
</template>
