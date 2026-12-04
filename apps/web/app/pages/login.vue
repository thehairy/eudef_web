<script setup lang="ts">
import { accessHome, safeRedirectPath } from '@eudef/domain'

/*
 * Member-Login mit Discord (Board „Member-Login“). Schritte: Start, Weiterleitung, Akte gefunden,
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

const eyebrow: Record<Step, { text: string, tone: string }> = {
  start: { text: 'ANMELDEN', tone: 'text-ink-muted' },
  redirect: { text: 'VERBINDE MIT DISCORD …', tone: 'text-ok-text' },
  found: { text: 'ERSTE ANMELDUNG', tone: 'text-ok-text' },
  none: { text: 'ERSTE ANMELDUNG', tone: 'text-ok-text' },
  claim: { text: 'KONTO ZUORDNEN', tone: 'text-ink-muted' },
  sent: { text: 'ANFRAGE GESENDET', tone: 'text-warn-text' },
  aborted: { text: 'ANMELDUNG ABGEBROCHEN', tone: 'text-danger-text' },
  unconfigured: { text: 'NICHT EINGERICHTET', tone: 'text-danger-text' },
}
</script>

<template>
  <div class="flex min-h-dvh flex-col">
    <header class="border-b border-line">
      <div class="mx-auto flex min-h-16 max-w-(--content-max) items-center gap-4 px-4 py-3 sm:px-8">
        <NuxtLink
          to="/"
          class="flex items-center gap-3"
        >
          <img
            src="/img/logo/eudef-emblem-hd.webp"
            alt=""
            width="40"
            height="40"
          >
          <span class="flex flex-col">
            <span class="font-display text-[20px] font-bold leading-none tracking-[0.08em]">EUDEF</span>
            <span class="type-tag text-ink-dim">EUROPEAN DEFENCE FORCE</span>
          </span>
        </NuxtLink>
        <NuxtLink
          to="/"
          class="ml-auto type-body-s text-ink-soft hover:text-ink"
        >
          Zur Startseite
        </NuxtLink>
      </div>
    </header>

    <main class="mx-auto flex w-full max-w-(--content-max) flex-1 flex-wrap items-center gap-12 px-4 py-12 sm:px-8">
      <section class="flex min-w-0 flex-[1_1_320px] flex-col gap-4">
        <p class="type-label tracking-[0.14em] text-accent-text">
          MEMBER-BEREICH
        </p>
        <h1 class="type-display-l uppercase">
          Einsatzportal
        </h1>
        <p class="type-body-l text-ink-soft">
          Missionen, Slots, AAR und deine Dienstakte – für Mitglieder der EUDEF.
        </p>
        <ol class="mt-4 flex flex-col gap-3">
          <li
            v-for="(item, i) in ['Slotten & Briefing', 'AAR & Feedback', 'Dossier & Beförderungen']"
            :key="item"
            class="flex items-center gap-4"
          >
            <span class="type-data text-accent-text">0{{ i + 1 }}</span>
            <span class="type-heading-s uppercase">{{ item }}</span>
          </li>
        </ol>
      </section>

      <section
        class="w-full max-w-[460px] flex-[1_1_360px] rounded-md border border-line bg-surface-200"
        aria-live="polite"
        data-testid="login-card"
      >
        <div class="flex flex-col gap-5 p-6 sm:p-8">
          <p
            class="type-label"
            :class="eyebrow[step].tone"
            :role="step === 'aborted' ? 'alert' : undefined"
          >
            {{ eyebrow[step].text }}
          </p>

          <!-- Start -->
          <template v-if="step === 'start'">
            <div>
              <h2 class="type-heading-l uppercase">
                Mit Discord anmelden
              </h2>
              <p class="mt-2 type-body text-ink-soft">
                Dein Discord-Konto ist dein Login. Ein eigenes Passwort für das Portal gibt es nicht.
              </p>
            </div>
            <DiscordButton
              :href="loginHref"
              label="Mit Discord anmelden"
              size="l"
              block
              @click="startLogin"
            />
            <USwitch
              v-model="remember"
              label="Angemeldet bleiben"
              description="30 Tage auf diesem Gerät, sonst bis zum Schließen des Browsers."
            />
            <div class="rounded-md border border-line bg-bg p-4">
              <p class="type-label text-ink-dim">
                DAS FRAGEN WIR BEI DISCORD AB
              </p>
              <ul class="mt-2 flex list-disc flex-col gap-1 pl-5 type-body-s text-ink-soft">
                <li>Discord-Name und ID</li>
                <li>ob du auf dem EUDEF-Server bist und welche Rollen du dort hast</li>
              </ul>
              <p class="mt-2 type-body-s text-ink-muted">
                Keine Nachrichten, keine Kontakte, kein Passwort.
              </p>
            </div>
            <p class="type-body-s text-ink-muted">
              Noch kein Mitglied? Melde dich trotzdem an – dein Profil wird angelegt und freigeschaltet, sobald du die Mitglieder-Rolle hast.
              <NuxtLink
                to="/#ueber-uns"
                class="text-accent-text underline"
              >So kommst du dazu</NuxtLink>
            </p>
          </template>

          <!-- Weiterleitung -->
          <template v-else-if="step === 'redirect'">
            <div>
              <h2 class="type-heading-l uppercase">
                Weiterleitung zu Discord
              </h2>
              <p class="mt-2 type-body text-ink-soft">
                Bestätige dort die Anmeldung. Danach kommst du automatisch zurück ins Portal.
              </p>
            </div>
            <UProgress
              animation="carousel"
              aria-label="Weiterleitung läuft"
            />
            <div class="flex flex-wrap gap-3">
              <UButton
                :to="loginHref"
                external
                variant="outline"
                color="neutral"
                label="Discord manuell öffnen"
              />
              <UButton
                variant="ghost"
                color="neutral"
                label="Abbrechen"
                @click="step = 'start'"
              />
            </div>
          </template>

          <!-- Akte gefunden -->
          <template v-else-if="step === 'found' && pending">
            <div>
              <h2 class="type-heading-l uppercase">
                Bist du das?
              </h2>
              <p class="mt-2 type-body text-ink-soft">
                Willkommen, <span class="font-mono">{{ discordName }}</span>. Wir haben eine passende Personalakte gefunden:
              </p>
            </div>
            <div
              class="rounded-md border border-line-strong bg-bg p-4"
              data-testid="found-member"
            >
              <p class="font-display text-2xl font-bold text-accent-text">
                {{ pending.callsign }}
              </p>
              <p class="type-body-s text-ink-soft">
                {{ [pending.rank, pending.career && `Laufbahn ${pending.career}`, ...pending.posts].filter(Boolean).join(' · ') }}
              </p>
            </div>
            <div class="flex flex-col gap-3">
              <UButton
                size="lg"
                block
                :loading="busy"
                label="Ja, weiter zum Portal"
                @click="answer('yes')"
              />
              <UButton
                size="lg"
                block
                variant="outline"
                color="neutral"
                :disabled="busy"
                label="Nein, das bin ich nicht"
                @click="answer('no')"
              />
            </div>
            <p class="type-caption text-ink-muted">
              Das fragen wir nur einmal. Danach ist dein Discord-Konto fest mit dieser Akte verbunden.
            </p>
          </template>

          <!-- Keine Akte -->
          <template v-else-if="step === 'none'">
            <div>
              <h2 class="type-heading-l uppercase">
                Willkommen bei der EUDEF
              </h2>
              <p class="mt-2 type-body text-ink-soft">
                Zu <span class="font-mono">{{ discordName }}</span> gibt es noch keine Personalakte. Bist du neu, oder schon dabei?
              </p>
            </div>
            <button
              type="button"
              class="flex flex-col gap-1 rounded-md border border-accent bg-accent-soft p-4 text-left hover:bg-surface-300"
              :disabled="busy"
              @click="createProfile"
            >
              <span class="type-heading-s uppercase">Ich bin neu – Profil anlegen</span>
              <span class="type-body-s text-ink-soft">Freigeschaltet wird es, sobald du die Mitglieder-Rolle hast.</span>
            </button>
            <button
              type="button"
              class="flex flex-col gap-1 rounded-md border border-line-strong bg-bg p-4 text-left hover:bg-surface-300"
              :disabled="busy"
              @click="step = 'claim'"
            >
              <span class="type-heading-s uppercase">Ich bin schon Mitglied</span>
              <span class="type-body-s text-ink-soft">Die Verwaltung ordnet dein Discord-Konto deiner Akte zu.</span>
            </button>
          </template>

          <!-- Konto zuordnen -->
          <template v-else-if="step === 'claim'">
            <div>
              <h2 class="type-heading-l uppercase">
                Wie heißt du im Clan?
              </h2>
              <p class="mt-2 type-body text-ink-soft">
                Die Verwaltung verbindet dein Discord-Konto dann mit deiner Personalakte.
              </p>
            </div>
            <form
              class="flex flex-col gap-4"
              @submit.prevent="requestClaim"
            >
              <UFormField
                label="Callsign"
                required
                :error="callsignError || undefined"
              >
                <UInput
                  v-model="callsign"
                  maxlength="64"
                  autocomplete="nickname"
                  class="w-full"
                />
              </UFormField>
              <div class="flex flex-wrap gap-3">
                <UButton
                  type="submit"
                  :loading="busy"
                  label="Zuordnung anfragen"
                />
                <UButton
                  variant="ghost"
                  color="neutral"
                  label="Zurück"
                  @click="step = 'none'"
                />
              </div>
            </form>
          </template>

          <!-- Anfrage gesendet -->
          <template v-else-if="step === 'sent'">
            <div>
              <h2 class="type-heading-l uppercase">
                Zuordnung wird geprüft
              </h2>
              <p class="mt-2 type-body text-ink-soft">
                Die Verwaltung prüft, ob <span class="font-mono">{{ discordName }}</span> zu „{{ sentCallsign }}“ gehört. Sobald das bestätigt ist, öffnet sich das Portal.
              </p>
            </div>
            <div>
              <UButton
                to="/portal/freischaltung"
                label="Zu deinem Profil"
              />
            </div>
            <p class="type-caption text-ink-muted">
              Bis dahin ist dein Profil angelegt, aber noch nicht freigeschaltet.
            </p>
          </template>

          <!-- Abgebrochen -->
          <template v-else-if="step === 'aborted'">
            <div>
              <h2 class="type-heading-l uppercase">
                Das hat nicht geklappt
              </h2>
              <p class="mt-2 type-body text-ink-soft">
                Discord hat keine Freigabe zurückgegeben. Entweder hast du die Anmeldung dort abgebrochen, oder Discord war gerade nicht erreichbar.
              </p>
            </div>
            <div class="flex flex-wrap items-center gap-3">
              <DiscordButton
                :href="loginHref"
                label="Erneut versuchen"
                @click="startLogin"
              />
              <UButton
                to="/"
                variant="ghost"
                color="neutral"
                label="Zur Startseite"
              />
            </div>
          </template>

          <!-- Nicht eingerichtet -->
          <template v-else-if="step === 'unconfigured'">
            <div>
              <h2 class="type-heading-l uppercase">
                Login nicht eingerichtet
              </h2>
              <p class="mt-2 type-body text-ink-soft">
                Für den Discord-Login fehlen auf dem Server Client-ID und Secret (NUXT_DISCORD_CLIENT_ID, NUXT_DISCORD_CLIENT_SECRET).
              </p>
            </div>
            <div>
              <UButton
                variant="outline"
                color="neutral"
                label="Zurück"
                @click="retry"
              />
            </div>
          </template>
        </div>
      </section>
    </main>

    <SiteFooter />
  </div>
</template>
