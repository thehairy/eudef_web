<script setup lang="ts">
import { formatGermanDate } from '@eudef/domain'

/* „Zugang gesperrt“ für Entlassene (ZK-12), Markup aus Panel.dc.html (Sperrbildschirm); von hier: „Meine Daten & Löschung“ (ZK-13) */
definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Zugang gesperrt · EUDEF', robots: 'noindex' })

const { me } = useAuth()
const discharge = computed(() => (me.value && me.value.state === 'discharged' ? me.value.discharge : null))
const name = computed(() => (me.value && me.value.state !== 'anonymous' ? (me.value.member?.callsign ?? me.value.discord.name) : ''))
const date = computed(() => (discharge.value?.on ? formatGermanDate(discharge.value.on) : ''))
</script>

<template>
  <PortalPage
    title="Zugang gesperrt"
    crumb="ZUGANG"
    no-countdown
  >
    <div class="pt-col g-20">
      <section
        class="eu-card pt-wrap pt-center g-20"
        style="padding: 24px"
        data-testid="discharged"
      >
        <div
          aria-hidden="true"
          class="eu-mono c-dim t-10 pt-flex pt-center"
          style="width: 72px; height: 72px; flex: none; border-radius: 50%; border: 1px dashed var(--line-strong); background: var(--bg); justify-content: center"
        >
          AVATAR
        </div>
        <div
          class="pt-col g-6"
          style="min-width: 0"
        >
          <p class="pt-label c-dim m-0">
            DISCORD-KONTO VERBUNDEN
          </p>
          <h2
            class="c-muted m-0"
            style="font-family: var(--font-display); font-weight: 700; font-size: 40px; line-height: 1"
          >
            {{ name }}
          </h2>
          <span
            class="eu-mono c-danger t-11"
            style="align-self: flex-start; letter-spacing: 0.06em; padding: 2px 7px; border-radius: 2px; border: 1px solid var(--danger)"
          >ENTLASSEN<template v-if="date"> · {{ date }}</template></span>
        </div>
      </section>
      <div
        class="pt-wrap g-20"
        style="align-items: flex-start"
      >
        <section
          class="pt-flex g-16"
          style="flex: 2 1 420px; min-width: 0; padding: 40px 32px; border: 1px dashed var(--line-strong); border-radius: 4px; background: var(--surface-100); flex-direction: column; align-items: flex-start"
          data-testid="discharged-text"
        >
          <svg
            width="40"
            height="40"
            viewBox="0 0 24 24"
            fill="none"
            stroke="#F2A0A0"
            stroke-width="1.75"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          ><rect
            x="4"
            y="11"
            width="16"
            height="10"
            rx="1"
          /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>
          <h2
            class="pt-display m-0"
            style="font-size: 32px; line-height: 1.05"
          >
            Dein Zugang zum Portal ist gesperrt
          </h2>
          <p
            class="c-soft m-0"
            style="max-width: 560px"
          >
            <template v-if="date">
              Du wurdest am {{ date }} aus der EUDEF entlassen.
            </template>
            Missionen, Slots und Akten sind für dich nicht mehr sichtbar.
          </p>
          <p
            v-if="discharge?.reason"
            class="c-muted t-14 m-0"
            style="max-width: 560px"
          >
            Vermerkter Grund: <span class="c-ink">{{ discharge.reason }}</span>
          </p>
          <div class="pt-wrap g-10">
            <NuxtLink
              to="/"
              style="min-height: 44px; display: inline-flex; align-items: center; padding: 0 18px; border-radius: 4px; border: 1px solid var(--line-control); background: var(--bg); color: var(--ink); font-size: 14px; font-weight: 600; text-decoration: none"
            >
              Zur öffentlichen Seite
            </NuxtLink>
            <NuxtLink
              to="/portal/konto#datenschutz"
              style="min-height: 44px; display: inline-flex; align-items: center; padding: 0 18px; border-radius: 4px; background: var(--accent); color: var(--bg); font-size: 14px; font-weight: 600; text-decoration: none"
            >
              Meine Daten &amp; Löschung
            </NuxtLink>
          </div>
        </section>
        <section
          class="eu-card pt-flex g-10"
          style="flex: 1 1 280px; min-width: 0; padding: 20px 22px; flex-direction: column"
        >
          <span class="pt-label c-dim">FRAGEN ODER WIEDERAUFNAHME?</span>
          <p class="c-soft t-14 m-0">
            Wende dich auf unserem Discord an die Kompanieführung. Eine Wiederaufnahme ist nur über sie möglich – danach ist das Portal wieder offen.
          </p>
        </section>
      </div>
    </div>
  </PortalPage>
</template>
