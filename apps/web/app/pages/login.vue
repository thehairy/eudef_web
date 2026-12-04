<script setup lang="ts">
import { accessHome, safeRedirectPath } from '@eudef/domain'

/*
 * Member-Login mit Discord, Markup und Stile aus EUDEF-Paket/1-Demo/Boards/Login.dc.html. Schritte: Start, Weiterleitung, Akte gefunden,
 * Keine Akte, Konto zuordnen, Anfrage gesendet, Abgebrochen. Den Zustand kennt der Server (/api/auth/me).
 */
definePageMeta({ layout: 'default' })
useSeoMeta({ title: 'Member-Login · EUDEF', robots: 'noindex' })

type Step = 'start' | 'redirect' | 'found' | 'none' | 'claim' | 'sent' | 'aborted' | 'unconfigured'

const route = useRoute()
const { refresh, me } = useAuth()

const remember = ref(true)
const step = ref<Step>('start')
const busy = ref(false)
const callsign = ref('')
const callsignError = ref('')
const sentCallsign = ref('')

const redirect = computed(() => safeRedirectPath(route.query.redirect))
const loginHref = computed(() => discordLoginHref({ remember: remember.value, redirect: redirect.value === '/portal' ? undefined : redirect.value }))
const discordName = computed(() => (me.value && me.value.state !== 'anonymous' ? me.value.discord.name : ''))
const pending = computed(() => (me.value && me.value.state === 'confirm' ? me.value.pending : null))

async function load() {
  if (route.query.status === 'abgebrochen') {
    step.value = 'aborted'
    return
  }
  if (route.query.status === 'nicht-eingerichtet') {
    step.value = 'unconfigured'
    return
  }
  const current = await refresh()
  if (current.state === 'anonymous') step.value = 'start'
  else if (current.state === 'confirm') step.value = 'found'
  else if (current.state === 'new') step.value = 'none'
  else if (current.state === 'member') await navigateTo(redirect.value, { replace: true })
  else await navigateTo(accessHome(current.state), { replace: true })
}
await load()

function startLogin() {
  step.value = 'redirect'
}

async function post(url: string, body?: Record<string, unknown>) {
  busy.value = true
  try {
    await $fetch(url, { method: 'POST', body })
  }
  finally {
    busy.value = false
  }
}

async function answer(value: 'yes' | 'no') {
  await post('/api/auth/confirm', { answer: value })
  const current = await refresh()
  if (current.state === 'new') step.value = 'none'
  else if (current.state !== 'anonymous') await navigateTo(current.state === 'member' ? redirect.value : accessHome(current.state))
}

async function createProfile() {
  await post('/api/auth/profile')
  await refresh()
  await navigateTo('/portal/freischaltung')
}

async function requestClaim() {
  callsignError.value = ''
  const value = callsign.value.trim()
  if (!value) {
    callsignError.value = 'Bitte gib dein Callsign ein.'
    return
  }
  await post('/api/auth/claim', { callsign: value })
  sentCallsign.value = value
  await refresh()
  step.value = 'sent'
}

async function retry() {
  await navigateTo({ path: '/login', query: route.query.redirect ? { redirect: route.query.redirect } : {} }, { replace: true })
  step.value = 'start'
}
</script>

<template>
  <div
    class="login-bg min-h-[100vh] flex flex-col text-ink font-sans text-[15px] leading-[1.55]"
  >
    <SiteHeader />

    <main
      class="flex items-center flex-[1_0_auto] w-full max-w-[1440px] my-0 mx-auto px-8 pt-18 pb-24 box-border flex-wrap justify-between gap-y-12 gap-x-16"
    >
      <!-- Einleitung -->
      <section
        aria-labelledby="login-title"
        class="flex gap-5 flex-[1_1_min(420px,100%)] min-w-0 max-w-[620px] flex-col"
      >
        <p class="m-0 font-mono text-[12px] tracking-[0.14em] text-accent-text">
          MEMBER-BEREICH
        </p>
        <h1
          id="login-title"
          class="font-display font-bold uppercase m-0 text-[clamp(48px,6vw,80px)] leading-[0.95] tracking-[0.02em]"
        >
          Einsatzportal
        </h1>
        <p
          class="text-ink-soft m-0 max-w-[520px] text-[18px]"
        >
          Missionen, Slots, AAR und deine Dienstakte – für Mitglieder der EUDEF.
        </p>
        <ul class="list-none mx-0 mt-2 mb-0 p-0 grid grid-cols-[repeat(auto-fit,minmax(min(170px,100%),1fr))] gap-px bg-line border border-line rounded-md overflow-hidden max-w-[560px]">
          <li
            v-for="(item, i) in ['Slotten & Briefing', 'AAR & Feedback', 'Dossier & Beförderungen']"
            :key="item"
            class="py-3.5 px-4 bg-surface-200"
          >
            <EuLabel
              class="block"
            >
              0{{ i + 1 }}
            </EuLabel><span class="font-semibold">{{ item }}</span>
          </li>
        </ul>
      </section>

      <!-- Login-Karte -->
      <EuCard
        aria-live="polite"
        class="flex-[0_1_460px] min-w-0"

        data-testid="login-card"
      >
        <!-- START -->
        <div
          v-if="step === 'start'"
          class="p-8 flex flex-col gap-5"
        >
          <div class="flex flex-col gap-2">
            <EuLabel
              as="p"
              class="text-ink-muted m-0"
            >
              ANMELDEN
            </EuLabel>
            <h2
              class="text-[32px] leading-[1.05] font-display font-bold uppercase m-0"
            >
              Mit Discord anmelden
            </h2>
            <p class="text-ink-soft m-0">
              Dein Discord-Konto ist dein Login. Ein eigenes Passwort für das Portal gibt es nicht.
            </p>
          </div>
          <EuButton
            variant="discord"
            size="l"
            :href="loginHref"

            @click="startLogin"
          >
            <img
              class="block w-6 h-4.5"
              src="/img/discord/discord-symbol-white.svg"
              alt=""
              width="24"
              height="18"
            >
            Mit Discord anmelden
          </EuButton>
          <label
            class="text-ink-soft text-[14px] flex items-center gap-2.5 min-h-11 cursor-pointer"
          >
            <input
              v-model="remember"
              class="w-5 h-5 m-0 [accent-color:var(--accent)] cursor-pointer"
              type="checkbox"
            >
            Angemeldet bleiben
          </label>
          <div
            class="flex flex-col gap-2.5 pt-4.5 border-t border-t-line"
          >
            <EuLabel
              as="p"
              class="m-0"
            >
              DAS FRAGEN WIR BEI DISCORD AB
            </EuLabel>
            <ul class="list-none m-0 p-0 text-[14px] flex flex-col gap-1.5">
              <li
                v-for="t in ['Discord-Name und Avatar', 'ob du auf dem EUDEF-Server bist und welche Rollen du dort hast']"
                :key="t"
                class="flex gap-2.5"
              >
                <svg
                  class="flex-none mt-0.75"
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="var(--accent-text)"
                  stroke-width="2"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  aria-hidden="true"
                ><path d="M20 6L9 17l-5-5" /></svg>{{ t }}
              </li>
            </ul>
            <p class="text-ink-muted text-[13px] m-0">
              Keine Nachrichten, keine Kontakte, kein Passwort. „Angemeldet bleiben“: 30 Tage auf diesem Gerät, sonst bis zum Schließen des Browsers.
            </p>
          </div>
          <p class="text-ink-muted text-[14px] m-0">
            Noch kein Mitglied? Melde dich trotzdem an – dein Profil wird angelegt und freigeschaltet, sobald du die Mitglieder-Rolle hast. <NuxtLink
              class="text-accent-text"
              to="/#ueber"
            >So kommst du dazu</NuxtLink>
          </p>
        </div>

        <!-- WEITERLEITUNG -->
        <div
          v-else-if="step === 'redirect'"
          class="p-8 flex flex-col gap-5"
        >
          <div
            role="status"
            class="flex flex-col gap-2"
          >
            <p class="m-0 font-mono text-[11px] tracking-[0.12em] text-accent-text">
              VERBINDE MIT DISCORD …
            </p>
            <h2
              class="text-[32px] leading-[1.05] font-display font-bold uppercase m-0"
            >
              Weiterleitung zu Discord
            </h2>
            <p class="text-ink-soft m-0">
              Bestätige dort die Anmeldung. Danach kommst du automatisch zurück ins Portal.
            </p>
          </div>
          <EuProgress :percent="60" />
          <div class="flex flex-wrap gap-2.5">
            <EuButton
              :href="loginHref"
            >
              Discord manuell öffnen
            </EuButton>
            <EuButton
              variant="ghost"

              @click="step = 'start'"
            >
              Abbrechen
            </EuButton>
          </div>
        </div>

        <!-- ERSTE ANMELDUNG: AKTE GEFUNDEN -->
        <div
          v-else-if="step === 'found' && pending"
          class="p-8 flex flex-col gap-5"
        >
          <div class="flex flex-col gap-2">
            <p class="m-0 font-mono text-[11px] tracking-[0.12em] text-accent-text">
              ERSTE ANMELDUNG
            </p>
            <h2
              class="text-[32px] leading-[1.05] font-display font-bold uppercase m-0"
            >
              Bist du das?
            </h2>
            <p class="text-ink-soft m-0">
              Willkommen, <span class="text-ink-dim">{{ discordName }}</span>. Wir haben eine passende Personalakte gefunden:
            </p>
          </div>
          <div
            class="flex items-center gap-4 p-4 border border-line-strong rounded-md bg-bg"

            data-testid="found-member"
          >
            <img
              v-if="pending.rankInsignia"
              class="block flex-none w-20 h-8.25 object-contain"
              :src="pending.rankInsignia"
              :alt="`Rangabzeichen ${pending.rank}`"
              :title="pending.rank ?? undefined"
              width="80"
              height="33"
            >
            <span
              class="flex flex-col min-w-0"
            >
              <span
                class="font-display font-bold uppercase text-[24px] leading-[1.1]"
              >{{ pending.callsign }}</span>
              <span class="text-ink-muted text-[13px]">{{ [pending.rank, pending.career && `Laufbahn ${pending.career}`, ...pending.posts].filter(Boolean).join(' · ') }}</span>
            </span>
          </div>
          <div class="flex flex-wrap gap-2.5">
            <EuButton
              variant="primary"

              :disabled="busy"

              @click="answer('yes')"
            >
              Ja, weiter zum Portal
            </EuButton>
            <EuButton

              :disabled="busy"

              @click="answer('no')"
            >
              Nein, das bin ich nicht
            </EuButton>
          </div>
          <p class="text-ink-muted text-[13px] m-0">
            Das fragen wir nur einmal. Danach ist dein Discord-Konto fest mit dieser Akte verbunden.
          </p>
        </div>

        <!-- KEINE AKTE GEFUNDEN -->
        <div
          v-else-if="step === 'none'"
          class="p-8 flex flex-col gap-5"
        >
          <div class="flex flex-col gap-2">
            <p class="m-0 font-mono text-[11px] tracking-[0.12em] text-accent-text">
              ERSTE ANMELDUNG
            </p>
            <h2
              class="text-[32px] leading-[1.05] font-display font-bold uppercase m-0"
            >
              Willkommen bei der EUDEF
            </h2>
            <p class="text-ink-soft m-0">
              Zu <span class="text-ink-dim">{{ discordName }}</span> gibt es noch keine Personalakte. Bist du neu, oder schon dabei?
            </p>
          </div>
          <div class="flex flex-col gap-2.5">
            <EuChoice
              primary
              title="Ich bin neu – Profil anlegen"
              sub="Freigeschaltet wird es, sobald du die Mitglieder-Rolle hast."
              :disabled="busy"
              @click="createProfile"
            />
            <EuChoice
              title="Ich bin schon Mitglied"
              sub="Die Verwaltung ordnet dein Discord-Konto deiner Akte zu."
              :disabled="busy"
              @click="step = 'claim'"
            />
          </div>
        </div>

        <!-- KONTO ZUORDNEN -->
        <form
          v-else-if="step === 'claim'"
          class="p-8 flex flex-col gap-5"

          novalidate
          @submit.prevent="requestClaim"
        >
          <div class="flex flex-col gap-2">
            <EuLabel
              as="p"
              class="text-ink-muted m-0"
            >
              KONTO ZUORDNEN
            </EuLabel>
            <h2
              class="text-[32px] leading-[1.05] font-display font-bold uppercase m-0"
            >
              Wie heißt du im Clan?
            </h2>
            <p class="text-ink-soft m-0">
              Die Verwaltung verbindet dein Discord-Konto dann mit deiner Personalakte.
            </p>
          </div>
          <EuField>
            Callsign *
            <EuInput
              v-model="callsign"
              type="text"
              maxlength="64"
              autocomplete="nickname"
              aria-label="Callsign"
              placeholder="so wie es in der OrBat steht"
              class="box-border font-sans"
            />
          </EuField>
          <p
            v-if="callsignError"
            role="alert"
            class="text-warn-text text-[13px] mx-0 -mt-2 mb-0"
          >
            {{ callsignError }}
          </p>
          <div class="flex flex-wrap gap-2.5">
            <EuButton
              variant="primary"
              type="submit"
              :disabled="busy"
            >
              Zuordnung anfragen
            </EuButton>
            <EuButton
              variant="ghost"

              @click="step = 'none'"
            >
              Zurück
            </EuButton>
          </div>
        </form>

        <!-- ANFRAGE GESENDET -->
        <div
          v-else-if="step === 'sent'"
          class="p-8 flex flex-col gap-5"
        >
          <div
            role="status"
            class="flex flex-col gap-2"
          >
            <EuLabel
              as="p"
              class="text-warn-text m-0"
            >
              ANFRAGE GESENDET
            </EuLabel>
            <h2
              class="text-[32px] leading-[1.05] font-display font-bold uppercase m-0"
            >
              Zuordnung wird geprüft
            </h2>
            <p class="text-ink-soft m-0">
              Die Verwaltung prüft, ob <span class="text-ink-dim">{{ discordName }}</span> zu „<strong class="text-ink">{{ sentCallsign }}</strong>“ gehört. Sobald das bestätigt ist, öffnet sich das Portal.
            </p>
          </div>
          <div class="flex flex-wrap gap-2.5">
            <EuButton
              to="/portal/freischaltung"
            >
              Zu deinem Profil
            </EuButton>
          </div>
          <p class="text-ink-muted text-[13px] m-0">
            Bis dahin ist dein Profil angelegt, aber noch nicht freigeschaltet.
          </p>
        </div>

        <!-- FEHLER / ABGEBROCHEN -->
        <div
          v-else-if="step === 'aborted'"
          class="p-8 flex flex-col gap-5"
        >
          <div
            role="alert"
            class="flex flex-col gap-2"
          >
            <EuLabel
              as="p"
              class="text-danger-text m-0"
            >
              ANMELDUNG ABGEBROCHEN
            </EuLabel>
            <h2
              class="text-[32px] leading-[1.05] font-display font-bold uppercase m-0"
            >
              Das hat nicht geklappt
            </h2>
            <p class="text-ink-soft m-0">
              Discord hat keine Freigabe zurückgegeben. Entweder hast du die Anmeldung dort abgebrochen, oder Discord war gerade nicht erreichbar.
            </p>
          </div>
          <div class="flex flex-wrap gap-2.5">
            <EuButton
              variant="discord"
              :href="loginHref"

              @click="startLogin"
            >
              <img
                class="block w-5 h-3.75"
                src="/img/discord/discord-symbol-white.svg"
                alt=""
                width="20"
                height="15"
              >Erneut versuchen
            </EuButton>
            <EuButton
              to="/"
            >
              Zur Startseite
            </EuButton>
          </div>
        </div>

        <!-- NICHT EINGERICHTET (gibt es in der Demo nicht) -->
        <div
          v-else-if="step === 'unconfigured'"
          class="p-8 flex flex-col gap-5"
        >
          <div
            role="alert"
            class="flex flex-col gap-2"
          >
            <EuLabel
              as="p"
              class="text-danger-text m-0"
            >
              NICHT EINGERICHTET
            </EuLabel>
            <h2
              class="text-[32px] leading-[1.05] font-display font-bold uppercase m-0"
            >
              Login nicht eingerichtet
            </h2>
            <p class="text-ink-soft m-0">
              Für den Discord-Login fehlen auf dem Server Client-ID und Secret (NUXT_DISCORD_CLIENT_ID, NUXT_DISCORD_CLIENT_SECRET).
            </p>
          </div>
          <div class="flex flex-wrap gap-2.5">
            <EuButton

              @click="retry"
            >
              Zurück
            </EuButton>
          </div>
        </div>
      </EuCard>
    </main>

    <SiteFooter />
  </div>
</template>
