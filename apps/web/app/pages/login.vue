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
    class="login-bg"
    style="min-height: 100vh; display: flex; flex-direction: column; color: var(--ink); font-family: var(--font-sans); font-size: 15px; line-height: 1.55"
  >
    <SiteHeader />

    <main
      class="pt-flex pt-center"
      style="flex: 1 0 auto; width: 100%; max-width: 1440px; margin: 0 auto; padding: 72px 32px 96px; box-sizing: border-box; flex-wrap: wrap; justify-content: space-between; gap: 48px 64px"
    >
      <!-- Einleitung -->
      <section
        aria-labelledby="login-title"
        class="pt-flex g-20"
        style="flex: 1 1 min(420px, 100%); min-width: 0; max-width: 620px; flex-direction: column"
      >
        <p style="margin: 0; font-family: var(--font-mono); font-size: 12px; letter-spacing: 0.14em; color: var(--accent-text)">
          MEMBER-BEREICH
        </p>
        <h1
          id="login-title"
          class="pt-display m-0"
          style="font-size: clamp(48px, 6vw, 80px); line-height: 0.95; letter-spacing: 0.02em"
        >
          Einsatzportal
        </h1>
        <p
          class="c-soft m-0"
          style="max-width: 520px; font-size: 18px"
        >
          Missionen, Slots, AAR und deine Dienstakte – für Mitglieder der EUDEF.
        </p>
        <ul style="list-style: none; margin: 8px 0 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(min(170px, 100%), 1fr)); gap: 1px; background: var(--line); border: 1px solid var(--line); border-radius: 4px; overflow: hidden; max-width: 560px">
          <li
            v-for="(item, i) in ['Slotten & Briefing', 'AAR & Feedback', 'Dossier & Beförderungen']"
            :key="item"
            style="padding: 14px 16px; background: var(--surface-200)"
          >
            <span
              class="pt-label c-dim"
              style="display: block"
            >0{{ i + 1 }}</span><span class="fw-600">{{ item }}</span>
          </li>
        </ul>
      </section>

      <!-- Login-Karte -->
      <section
        aria-live="polite"
        class="eu-card"
        style="flex: 0 1 460px; min-width: 0"
        data-testid="login-card"
      >
        <!-- START -->
        <div
          v-if="step === 'start'"
          class="pt-col g-20"
          :style="card"
        >
          <div class="pt-col g-8">
            <p class="pt-label c-muted m-0">
              ANMELDEN
            </p>
            <h2
              class="pt-display m-0"
              :style="h2"
            >
              Mit Discord anmelden
            </h2>
            <p class="c-soft m-0">
              Dein Discord-Konto ist dein Login. Ein eigenes Passwort für das Portal gibt es nicht.
            </p>
          </div>
          <a
            :href="loginHref"
            :style="`display: inline-flex; align-items: center; justify-content: center; gap: 10px; min-height: 52px; padding: 0 24px; border-radius: 4px; text-decoration: none; font-size: 16px; font-weight: 600; ${btnDiscord}`"
            @click="startLogin"
          >
            <img
              src="/img/discord/discord-symbol-white.svg"
              alt=""
              width="24"
              height="18"
              style="display: block; width: 24px; height: 18px"
            >
            Mit Discord anmelden
          </a>
          <label
            class="c-soft t-14 pt-flex pt-center g-10"
            style="min-height: 44px; cursor: pointer"
          >
            <input
              v-model="remember"
              type="checkbox"
              style="width: 20px; height: 20px; margin: 0; accent-color: var(--accent); cursor: pointer"
            >
            Angemeldet bleiben
          </label>
          <div
            class="pt-col g-10"
            style="padding-top: 18px; border-top: 1px solid var(--line)"
          >
            <p class="pt-label c-dim m-0">
              DAS FRAGEN WIR BEI DISCORD AB
            </p>
            <ul class="pt-list t-14 pt-col g-6">
              <li
                v-for="t in ['Discord-Name und Avatar', 'ob du auf dem EUDEF-Server bist und welche Rollen du dort hast']"
                :key="t"
                class="pt-flex g-10"
              >
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="var(--accent-text)"
                  stroke-width="2"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  aria-hidden="true"
                  style="flex: none; margin-top: 3px"
                ><path d="M20 6L9 17l-5-5" /></svg>{{ t }}
              </li>
            </ul>
            <p class="c-muted t-13 m-0">
              Keine Nachrichten, keine Kontakte, kein Passwort. „Angemeldet bleiben“: 30 Tage auf diesem Gerät, sonst bis zum Schließen des Browsers.
            </p>
          </div>
          <p class="c-muted t-14 m-0">
            Noch kein Mitglied? Melde dich trotzdem an – dein Profil wird angelegt und freigeschaltet, sobald du die Mitglieder-Rolle hast. <NuxtLink
              to="/#ueber"
              style="color: var(--accent-text)"
            >So kommst du dazu</NuxtLink>
          </p>
        </div>

        <!-- WEITERLEITUNG -->
        <div
          v-else-if="step === 'redirect'"
          class="pt-col g-20"
          :style="card"
        >
          <div
            role="status"
            class="pt-col g-8"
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
            <p class="c-soft m-0">
              Bestätige dort die Anmeldung. Danach kommst du automatisch zurück ins Portal.
            </p>
          </div>
          <div style="height: 6px; background: var(--line); border-radius: 3px">
            <div style="width: 60%; height: 6px; border-radius: 3px; background: var(--accent)" />
          </div>
          <div class="pt-wrap g-10">
            <a
              :href="loginHref"
              :style="`${btn}; ${btnOutline}`"
            >Discord manuell öffnen</a>
            <button
              type="button"
              class="c-soft"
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
          class="pt-col g-20"
          :style="card"
        >
          <div class="pt-col g-8">
            <p :style="eyebrowAccent">
              ERSTE ANMELDUNG
            </p>
            <h2
              class="pt-display m-0"
              :style="h2"
            >
              Bist du das?
            </h2>
            <p class="c-soft m-0">
              Willkommen, <span class="c-dim">{{ discordName }}</span>. Wir haben eine passende Personalakte gefunden:
            </p>
          </div>
          <div
            class="pt-flex pt-center g-16"
            style="padding: 16px; border: 1px solid var(--line-strong); border-radius: 4px; background: var(--bg)"
            data-testid="found-member"
          >
            <img
              v-if="pending.rankInsignia"
              :src="pending.rankInsignia"
              :alt="`Rangabzeichen ${pending.rank}`"
              :title="pending.rank ?? undefined"
              width="80"
              height="33"
              style="display: block; flex: none; width: 80px; height: 33px; object-fit: contain"
            >
            <span
              class="pt-col"
              style="min-width: 0"
            >
              <span
                class="pt-display"
                style="font-size: 24px; line-height: 1.1"
              >{{ pending.callsign }}</span>
              <span class="c-muted t-13">{{ [pending.rank, pending.career && `Laufbahn ${pending.career}`, ...pending.posts].filter(Boolean).join(' · ') }}</span>
            </span>
          </div>
          <div class="pt-wrap g-10">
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
              class="pt-control t-14 fw-600"
              :disabled="busy"
              style="min-height: 44px; padding: 0 18px; background: var(--bg); cursor: pointer"
              @click="answer('no')"
            >
              Nein, das bin ich nicht
            </button>
          </div>
          <p class="c-muted t-13 m-0">
            Das fragen wir nur einmal. Danach ist dein Discord-Konto fest mit dieser Akte verbunden.
          </p>
        </div>

        <!-- KEINE AKTE GEFUNDEN -->
        <div
          v-else-if="step === 'none'"
          class="pt-col g-20"
          :style="card"
        >
          <div class="pt-col g-8">
            <p :style="eyebrowAccent">
              ERSTE ANMELDUNG
            </p>
            <h2
              class="pt-display m-0"
              :style="h2"
            >
              Willkommen bei der EUDEF
            </h2>
            <p class="c-soft m-0">
              Zu <span class="c-dim">{{ discordName }}</span> gibt es noch keine Personalakte. Bist du neu, oder schon dabei?
            </p>
          </div>
          <div class="pt-col g-10">
            <button
              type="button"
              :disabled="busy"
              style="display: flex; flex-direction: column; align-items: flex-start; gap: 2px; padding: 14px 16px; border-radius: 4px; border: 1px solid var(--accent); background: var(--bg); color: var(--ink); text-align: left; cursor: pointer"
              @click="createProfile"
            >
              <span class="t-15 fw-600">Ich bin neu – Profil anlegen</span><span class="c-muted t-13">Freigeschaltet wird es, sobald du die Mitglieder-Rolle hast.</span>
            </button>
            <button
              type="button"
              class="pt-control pt-col"
              :disabled="busy"
              style="align-items: flex-start; gap: 2px; padding: 14px 16px; background: var(--bg); text-align: left; cursor: pointer"
              @click="step = 'claim'"
            >
              <span class="t-15 fw-600">Ich bin schon Mitglied</span><span class="c-muted t-13">Die Verwaltung ordnet dein Discord-Konto deiner Akte zu.</span>
            </button>
          </div>
        </div>

        <!-- KONTO ZUORDNEN -->
        <form
          v-else-if="step === 'claim'"
          class="pt-col g-20"
          :style="card"
          novalidate
          @submit.prevent="requestClaim"
        >
          <div class="pt-col g-8">
            <p class="pt-label c-muted m-0">
              KONTO ZUORDNEN
            </p>
            <h2
              class="pt-display m-0"
              :style="h2"
            >
              Wie heißt du im Clan?
            </h2>
            <p class="c-soft m-0">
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
              class="pt-control t-15"
              style="box-sizing: border-box; min-height: 44px; padding: 0 12px; background: var(--bg); font-family: var(--font-sans)"
            >
          </label>
          <p
            v-if="callsignError"
            role="alert"
            class="c-warn t-13"
            style="margin: -8px 0 0"
          >
            {{ callsignError }}
          </p>
          <div class="pt-wrap g-10">
            <button
              type="submit"
              :disabled="busy"
              :style="`${btn}; border: 1px solid var(--accent); background: var(--accent); color: var(--bg)`"
            >
              Zuordnung anfragen
            </button>
            <button
              type="button"
              class="c-soft"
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
          class="pt-col g-20"
          :style="card"
        >
          <div
            role="status"
            class="pt-col g-8"
          >
            <p class="pt-label c-warn m-0">
              ANFRAGE GESENDET
            </p>
            <h2
              class="pt-display m-0"
              :style="h2"
            >
              Zuordnung wird geprüft
            </h2>
            <p class="c-soft m-0">
              Die Verwaltung prüft, ob <span class="c-dim">{{ discordName }}</span> zu „<strong class="c-ink">{{ sentCallsign }}</strong>“ gehört. Sobald das bestätigt ist, öffnet sich das Portal.
            </p>
          </div>
          <div class="pt-wrap g-10">
            <NuxtLink
              to="/portal/freischaltung"
              :style="`${btn}; ${btnOutline}`"
            >
              Zu deinem Profil
            </NuxtLink>
          </div>
          <p class="c-muted t-13 m-0">
            Bis dahin ist dein Profil angelegt, aber noch nicht freigeschaltet.
          </p>
        </div>

        <!-- FEHLER / ABGEBROCHEN -->
        <div
          v-else-if="step === 'aborted'"
          class="pt-col g-20"
          :style="card"
        >
          <div
            role="alert"
            class="pt-col g-8"
          >
            <p class="pt-label c-danger m-0">
              ANMELDUNG ABGEBROCHEN
            </p>
            <h2
              class="pt-display m-0"
              :style="h2"
            >
              Das hat nicht geklappt
            </h2>
            <p class="c-soft m-0">
              Discord hat keine Freigabe zurückgegeben. Entweder hast du die Anmeldung dort abgebrochen, oder Discord war gerade nicht erreichbar.
            </p>
          </div>
          <div class="pt-wrap g-10">
            <a
              :href="loginHref"
              :style="`${btn}; gap: 8px; ${btnDiscord}`"
              @click="startLogin"
            ><img
              src="/img/discord/discord-symbol-white.svg"
              alt=""
              width="20"
              height="15"
              style="display: block; width: 20px; height: 15px"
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
          class="pt-col g-20"
          :style="card"
        >
          <div
            role="alert"
            class="pt-col g-8"
          >
            <p class="pt-label c-danger m-0">
              NICHT EINGERICHTET
            </p>
            <h2
              class="pt-display m-0"
              :style="h2"
            >
              Login nicht eingerichtet
            </h2>
            <p class="c-soft m-0">
              Für den Discord-Login fehlen auf dem Server Client-ID und Secret (NUXT_DISCORD_CLIENT_ID, NUXT_DISCORD_CLIENT_SECRET).
            </p>
          </div>
          <div class="pt-wrap g-10">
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
