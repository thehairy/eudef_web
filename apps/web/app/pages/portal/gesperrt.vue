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
    <div class="flex flex-col gap-5">
      <section
        class="eu-card flex flex-wrap items-center gap-5 p-6"

        data-testid="discharged"
      >
        <div
          aria-hidden="true"
          class="font-mono text-ink-dim text-[10px] flex items-center w-18 h-18 flex-none rounded-[50%] border border-dashed border-line-strong bg-bg justify-center"
        >
          AVATAR
        </div>
        <div
          class="flex flex-col gap-1.5 min-w-0"
        >
          <p class="pt-label text-ink-dim m-0">
            DISCORD-KONTO VERBUNDEN
          </p>
          <h2
            class="text-ink-muted m-0 font-display font-bold text-[40px] leading-[1]"
          >
            {{ name }}
          </h2>
          <span
            class="font-mono text-danger-text text-[11px] self-start tracking-[0.06em] py-0.5 px-1.75 rounded-xs border border-danger"
          >ENTLASSEN<template v-if="date"> · {{ date }}</template></span>
        </div>
      </section>
      <div
        class="flex flex-wrap gap-5 items-start"
      >
        <section
          class="flex gap-4 flex-[2_1_420px] min-w-0 py-10 px-8 border border-dashed border-line-strong rounded-md bg-surface-100 flex-col items-start"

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
            class="pt-display m-0 text-[32px] leading-[1.05]"
          >
            Dein Zugang zum Portal ist gesperrt
          </h2>
          <p
            class="text-ink-soft m-0 max-w-[560px]"
          >
            <template v-if="date">
              Du wurdest am {{ date }} aus der EUDEF entlassen.
            </template>
            Missionen, Slots und Akten sind für dich nicht mehr sichtbar.
          </p>
          <p
            v-if="discharge?.reason"
            class="text-ink-muted text-[14px] m-0 max-w-[560px]"
          >
            Vermerkter Grund: <span class="text-ink">{{ discharge.reason }}</span>
          </p>
          <div class="flex flex-wrap gap-2.5">
            <NuxtLink
              class="min-h-11 inline-flex items-center py-0 px-4.5 rounded-md border border-line-control bg-bg text-ink text-[14px] font-semibold no-underline"
              to="/"
            >
              Zur öffentlichen Seite
            </NuxtLink>
            <NuxtLink
              class="min-h-11 inline-flex items-center py-0 px-4.5 rounded-md bg-accent text-bg text-[14px] font-semibold no-underline"
              to="/portal/konto#datenschutz"
            >
              Meine Daten &amp; Löschung
            </NuxtLink>
          </div>
        </section>
        <section
          class="eu-card flex gap-2.5 flex-[1_1_280px] min-w-0 py-5 px-5.5 flex-col"
        >
          <span class="pt-label text-ink-dim">FRAGEN ODER WIEDERAUFNAHME?</span>
          <p class="text-ink-soft text-[14px] m-0">
            Wende dich auf unserem Discord an die Kompanieführung. Eine Wiederaufnahme ist nur über sie möglich – danach ist das Portal wieder offen.
          </p>
        </section>
      </div>
    </div>
  </PortalPage>
</template>
