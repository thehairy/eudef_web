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

const card = 'padding: 32px'
const h2 = 'font-size: 32px; line-height: 1.05'
const eyebrowAccent = 'margin: 0; font-family: var(--font-mono); font-size: 11px; letter-spacing: 0.12em; color: var(--accent-text)'
const btn = 'display: inline-flex; align-items: center; min-height: 44px; padding: 0 18px; border-radius: 4px; font-size: 14px; font-weight: 600; text-decoration: none; cursor: pointer'
const btnDiscord = 'background: var(--discord); color: #FFFFFF; border: 1px solid var(--discord)'
const btnOutline = 'border: 1px solid var(--line-control); background: transparent; color: var(--ink)'
const btnQuiet = 'border: 1px solid transparent; background: transparent'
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
          class="pt-display m-0 text-[clamp(48px,6vw,80px)] leading-[0.95] tracking-[0.02em]"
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
            <span
              class="pt-label text-ink-dim block"
            >0{{ i + 1 }}</span><span class="font-semibold">{{ item }}</span>
          </li>
        </ul>
      </section>

      <!-- Login-Karte -->
      <section
        aria-live="polite"
        class="eu-card flex-[0_1_460px] min-w-0"

        data-testid="login-card"
      >
        <!-- START -->
        <div
          v-if="step === 'start'"
          class="flex flex-col gap-5"
          :style="card"
        >
          <div class="flex flex-col gap-2">
            <p class="pt-label text-ink-muted m-0">
              ANMELDEN
            </p>
            <h2
              class="pt-display m-0"
              :style="h2"
            >
              Mit Discord anmelden
            </h2>
            <p class="text-ink-soft m-0">
              Dein Discord-Konto ist dein Login. Ein eigenes Passwort für das Portal gibt es nicht.
            </p>
          </div>
          <a
            :href="loginHref"
            :style="`display: inline-flex; align-items: center; justify-content: center; gap: 10px; min-height: 52px; padding: 0 24px; border-radius: 4px; text-decoration: none; font-size: 16px; font-weight: 600; ${btnDiscord}`"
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
          </a>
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
            <p class="pt-label text-ink-dim m-0">
              DAS FRAGEN WIR BEI DISCORD AB
            </p>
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
          class="flex flex-col gap-5"
          :style="card"
        >
          <div
            role="status"
            class="flex flex-col gap-2"
          >
            <p :style="eyebrowAccent">
              VERBINDE MIT DISCORD …
            </p>
            <h2
              class="pt-display m-0"
              :style="h2"
            >
              Weiterleitung zu Discord
            </h2>
            <p class="text-ink-soft m-0">
              Bestätige dort die Anmeldung. Danach kommst du automatisch zurück ins Portal.
            </p>
          </div>
          <div class="h-1.5 bg-line rounded-sm">
            <div class="w-[60%] h-1.5 rounded-sm bg-accent" />
          </div>
          <div class="flex flex-wrap gap-2.5">
            <a
              :href="loginHref"
              :style="`${btn}; ${btnOutline}`"
            >Discord manuell öffnen</a>
            <button
              type="button"
              class="text-ink-soft"
              :style="`${btn}; ${btnQuiet}`"
              @click="step = 'start'"
            >
              Abbrechen
            </button>
          </div>
        </div>

        <!-- ERSTE ANMELDUNG: AKTE GEFUNDEN -->
        <div
          v-else-if="step === 'found' && pending"
          class="flex flex-col gap-5"
          :style="card"
        >
          <div class="flex flex-col gap-2">
            <p :style="eyebrowAccent">
              ERSTE ANMELDUNG
            </p>
            <h2
              class="pt-display m-0"
              :style="h2"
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
                class="pt-display text-[24px] leading-[1.1]"
              >{{ pending.callsign }}</span>
              <span class="text-ink-muted text-[13px]">{{ [pending.rank, pending.career && `Laufbahn ${pending.career}`, ...pending.posts].filter(Boolean).join(' · ') }}</span>
            </span>
          </div>
          <div class="flex flex-wrap gap-2.5">
            <button
              type="button"
              :disabled="busy"
              :style="`${btn}; border: none; background: var(--accent); color: var(--bg)`"
              @click="answer('yes')"
            >
              Ja, weiter zum Portal
            </button>
            <button
              type="button"
              class="pt-control text-[14px] font-semibold min-h-11 py-0 px-4.5 bg-bg cursor-pointer"
              :disabled="busy"

              @click="answer('no')"
            >
              Nein, das bin ich nicht
            </button>
          </div>
          <p class="text-ink-muted text-[13px] m-0">
            Das fragen wir nur einmal. Danach ist dein Discord-Konto fest mit dieser Akte verbunden.
          </p>
        </div>

        <!-- KEINE AKTE GEFUNDEN -->
        <div
          v-else-if="step === 'none'"
          class="flex flex-col gap-5"
          :style="card"
        >
          <div class="flex flex-col gap-2">
            <p :style="eyebrowAccent">
              ERSTE ANMELDUNG
            </p>
            <h2
              class="pt-display m-0"
              :style="h2"
            >
              Willkommen bei der EUDEF
            </h2>
            <p class="text-ink-soft m-0">
              Zu <span class="text-ink-dim">{{ discordName }}</span> gibt es noch keine Personalakte. Bist du neu, oder schon dabei?
            </p>
          </div>
          <div class="flex flex-col gap-2.5">
            <button
              class="flex flex-col items-start gap-0.5 py-3.5 px-4 rounded-md border border-accent bg-bg text-ink text-left cursor-pointer"
              type="button"
              :disabled="busy"

              @click="createProfile"
            >
              <span class="text-[15px] font-semibold">Ich bin neu – Profil anlegen</span><span class="text-ink-muted text-[13px]">Freigeschaltet wird es, sobald du die Mitglieder-Rolle hast.</span>
            </button>
            <button
              type="button"
              class="pt-control flex flex-col items-start gap-0.5 py-3.5 px-4 bg-bg text-left cursor-pointer"
              :disabled="busy"

              @click="step = 'claim'"
            >
              <span class="text-[15px] font-semibold">Ich bin schon Mitglied</span><span class="text-ink-muted text-[13px]">Die Verwaltung ordnet dein Discord-Konto deiner Akte zu.</span>
            </button>
          </div>
        </div>

        <!-- KONTO ZUORDNEN -->
        <form
          v-else-if="step === 'claim'"
          class="flex flex-col gap-5"
          :style="card"
          novalidate
          @submit.prevent="requestClaim"
        >
          <div class="flex flex-col gap-2">
            <p class="pt-label text-ink-muted m-0">
              KONTO ZUORDNEN
            </p>
            <h2
              class="pt-display m-0"
              :style="h2"
            >
              Wie heißt du im Clan?
            </h2>
            <p class="text-ink-soft m-0">
              Die Verwaltung verbindet dein Discord-Konto dann mit deiner Personalakte.
            </p>
          </div>
          <label class="eu-field">Callsign *
            <input
              v-model="callsign"
              type="text"
              maxlength="64"
              autocomplete="nickname"
              aria-label="Callsign"
              placeholder="so wie es in der OrBat steht"
              class="pt-control text-[15px] box-border min-h-11 py-0 px-3 bg-bg font-sans"
            >
          </label>
          <p
            v-if="callsignError"
            role="alert"
            class="text-warn-text text-[13px] mx-0 -mt-2 mb-0"
          >
            {{ callsignError }}
          </p>
          <div class="flex flex-wrap gap-2.5">
            <button
              type="submit"
              :disabled="busy"
              :style="`${btn}; border: 1px solid var(--accent); background: var(--accent); color: var(--bg)`"
            >
              Zuordnung anfragen
            </button>
            <button
              type="button"
              class="text-ink-soft"
              :style="`${btn}; ${btnQuiet}`"
              @click="step = 'none'"
            >
              Zurück
            </button>
          </div>
        </form>

        <!-- ANFRAGE GESENDET -->
        <div
          v-else-if="step === 'sent'"
          class="flex flex-col gap-5"
          :style="card"
        >
          <div
            role="status"
            class="flex flex-col gap-2"
          >
            <p class="pt-label text-warn-text m-0">
              ANFRAGE GESENDET
            </p>
            <h2
              class="pt-display m-0"
              :style="h2"
            >
              Zuordnung wird geprüft
            </h2>
            <p class="text-ink-soft m-0">
              Die Verwaltung prüft, ob <span class="text-ink-dim">{{ discordName }}</span> zu „<strong class="text-ink">{{ sentCallsign }}</strong>“ gehört. Sobald das bestätigt ist, öffnet sich das Portal.
            </p>
          </div>
          <div class="flex flex-wrap gap-2.5">
            <NuxtLink
              to="/portal/freischaltung"
              :style="`${btn}; ${btnOutline}`"
            >
              Zu deinem Profil
            </NuxtLink>
          </div>
          <p class="text-ink-muted text-[13px] m-0">
            Bis dahin ist dein Profil angelegt, aber noch nicht freigeschaltet.
          </p>
        </div>

        <!-- FEHLER / ABGEBROCHEN -->
        <div
          v-else-if="step === 'aborted'"
          class="flex flex-col gap-5"
          :style="card"
        >
          <div
            role="alert"
            class="flex flex-col gap-2"
          >
            <p class="pt-label text-danger-text m-0">
              ANMELDUNG ABGEBROCHEN
            </p>
            <h2
              class="pt-display m-0"
              :style="h2"
            >
              Das hat nicht geklappt
            </h2>
            <p class="text-ink-soft m-0">
              Discord hat keine Freigabe zurückgegeben. Entweder hast du die Anmeldung dort abgebrochen, oder Discord war gerade nicht erreichbar.
            </p>
          </div>
          <div class="flex flex-wrap gap-2.5">
            <a
              :href="loginHref"
              :style="`${btn}; gap: 8px; ${btnDiscord}`"
              @click="startLogin"
            ><img
              class="block w-5 h-3.75"
              src="/img/discord/discord-symbol-white.svg"
              alt=""
              width="20"
              height="15"
            >Erneut versuchen</a>
            <NuxtLink
              to="/"
              :style="`${btn}; ${btnOutline}`"
            >
              Zur Startseite
            </NuxtLink>
          </div>
        </div>

        <!-- NICHT EINGERICHTET (gibt es in der Demo nicht) -->
        <div
          v-else-if="step === 'unconfigured'"
          class="flex flex-col gap-5"
          :style="card"
        >
          <div
            role="alert"
            class="flex flex-col gap-2"
          >
            <p class="pt-label text-danger-text m-0">
              NICHT EINGERICHTET
            </p>
            <h2
              class="pt-display m-0"
              :style="h2"
            >
              Login nicht eingerichtet
            </h2>
            <p class="text-ink-soft m-0">
              Für den Discord-Login fehlen auf dem Server Client-ID und Secret (NUXT_DISCORD_CLIENT_ID, NUXT_DISCORD_CLIENT_SECRET).
            </p>
          </div>
          <div class="flex flex-wrap gap-2.5">
            <button
              type="button"
              :style="`${btn}; ${btnOutline}`"
              @click="retry"
            >
              Zurück
            </button>
          </div>
        </div>
      </section>
    </main>

    <SiteFooter />
  </div>
</template>
