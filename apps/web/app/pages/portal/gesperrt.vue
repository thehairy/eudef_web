<script setup lang="ts">
import { formatGermanDate } from '@eudef/domain'

/* „Zugang gesperrt“ für Entlassene (ZK-12); von hier erreichbar: „Meine Daten & Löschung“ (ZK-13) */
definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Zugang gesperrt · EUDEF', robots: 'noindex' })

const { me } = useAuth()
const discharge = computed(() => (me.value && me.value.state === 'discharged' ? me.value.discharge : null))
const name = computed(() => (me.value && me.value.state !== 'anonymous' ? (me.value.member?.callsign ?? me.value.discord.name) : ''))
const date = computed(() => (discharge.value?.on ? formatGermanDate(discharge.value.on) : ''))
</script>

<template>
  <div class="flex flex-col gap-6">
    <header>
      <p class="type-label text-ink-dim">
        EUDEF / ZUGANG
      </p>
      <h1 class="type-heading-l mt-1 uppercase">
        Zugang gesperrt
      </h1>
    </header>

    <div class="flex flex-wrap gap-6">
      <section
        class="flex min-w-0 flex-[2_1_360px] flex-col items-start gap-4 rounded-md border border-line bg-surface-200 p-6"
        data-testid="discharged"
      >
        <div class="flex flex-wrap items-center gap-3">
          <p class="font-display text-xl font-bold">
            {{ name }}
          </p>
          <span class="rounded-xs border border-danger-line px-2 py-1 type-tag text-danger-text">ENTLASSEN<template v-if="date"> · {{ date }}</template></span>
        </div>
        <h2 class="type-heading-m uppercase">
          Dein Zugang zum Portal ist gesperrt
        </h2>
        <p class="type-body text-ink-soft">
          <template v-if="date">
            Du wurdest am {{ date }} aus der EUDEF entlassen.
          </template>
          Missionen, Slots und Akten sind für dich nicht mehr sichtbar.
        </p>
        <p
          v-if="discharge?.reason"
          class="type-body text-ink-soft"
        >
          Vermerkter Grund: <span class="text-ink">{{ discharge.reason }}</span>
        </p>
        <div class="flex flex-wrap gap-3">
          <UButton
            to="/"
            variant="outline"
            color="neutral"
            label="Zur öffentlichen Seite"
          />
          <UButton
            to="/portal/konto#datenschutz"
            label="Meine Daten & Löschung"
          />
        </div>
      </section>
      <section class="flex min-w-0 flex-[1_1_280px] flex-col gap-3 rounded-md border border-line bg-surface-200 p-6">
        <p class="type-label text-ink-dim">
          FRAGEN ODER WIEDERAUFNAHME?
        </p>
        <p class="type-body text-ink-soft">
          Wende dich auf unserem Discord an die Kompanieführung. Eine Wiederaufnahme ist nur über sie möglich – danach ist das Portal wieder offen.
        </p>
      </section>
    </div>
  </div>
</template>
