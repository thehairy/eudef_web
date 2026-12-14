<script setup lang="ts">
/*
 * Gastansicht einer Mission („Einsatzakte“, Mockup C vom 06.12.2026): Wie sieht ein Einsatzabend bei uns aus?
 * Öffentlich und ohne Anmeldung; Mitglieder sehen dieselbe Seite mit einem Weg zurück zur Mission.
 * Inhalt und Grenzen: server/lib/public-mission.ts. Ablauf und Rufnamen stellt man im Baustein „Nächste Einsätze“ ein.
 */
import { mapArtUrl } from '@eudef/domain'

const route = useRoute()
const config = useRuntimeConfig()
const { me, refresh } = useAuth()
await useAsyncData('einsatz:me', () => refresh().catch(() => null))
const member = computed(() => me.value?.state === 'member')

const id = computed(() => Number(route.params.id))
const { data: m, error } = await useFetch(() => `/api/public/missions/${id.value}`)
if (error.value || !m.value) throw createError({ statusCode: 404, message: 'Diesen Einsatz gibt es nicht oder er ist nicht veröffentlicht.', fatal: true })
/* Aktuell halten: Die Gastansicht kommt aus einem Server-Cache (1 Minute), deshalb hier nur jede Minute und kurz nach
 * Beginn/Ende nachladen. Nur übernehmen, was der Server liefert: ist die Mission inzwischen weg, bleibt der letzte Stand. */
useLiveRefresh([], async () => {
  const fresh = await $fetch(`/api/public/missions/${id.value}`).catch(() => null)
  if (fresh) m.value = fresh
}, { fallbackMs: 60_000, at: () => [m.value?.startsAt, m.value?.endsAt] })

const TIME = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit' })
const DAY = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' })
const time = (d: string | Date) => TIME.format(new Date(d))
const day = (d: string | Date) => DAY.format(new Date(d)).replace(',', '')

const mission = computed(() => m.value!)
const when = computed(() => `${day(mission.value.startsAt)} · ${time(mission.value.startsAt)} Uhr`)
useSeoMeta({
  title: () => `${mission.value.title} · EUDEF`,
  description: () => `${when.value} · ${mission.value.map.name || 'Karte offen'} · ${mission.value.slots.taken} / ${mission.value.slots.total} Slots belegt. So sieht ein Einsatzabend bei EUDEF aus.`,
  ogTitle: () => `${mission.value.title} · EUDEF`,
  ogDescription: () => `${when.value} · ${mission.value.slots.taken} / ${mission.value.slots.total} Slots belegt`,
  ogType: 'website',
})
// Eigenes Vorschaubild nur, wenn die Karte eine echte Bildadresse hat (data:-Bilder zeigen Discord & Co. nicht)
const origin = useSiteOrigin()
const mapImage = computed(() => {
  const img = mission.value.map.image
  if (!img || img.startsWith('data:')) return null
  return img.startsWith('/') ? origin + img : img
})
if (mapImage.value) useSeoMeta({ ogImage: () => mapImage.value!, ogImageWidth: null, ogImageHeight: null, ogImageAlt: () => mission.value.map.name || mission.value.title })
// Strukturierte Daten: Einsatzabend als Online-Event (schema.org), damit Suchmaschinen Termin und Veranstalter kennen
useHead({
  script: [{
    type: 'application/ld+json',
    innerHTML: () => JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'Event',
      'name': mission.value.title,
      'startDate': new Date(mission.value.startsAt).toISOString(),
      'endDate': new Date(mission.value.endsAt).toISOString(),
      'eventAttendanceMode': 'https://schema.org/OnlineEventAttendanceMode',
      'eventStatus': 'https://schema.org/EventScheduled',
      'location': { '@type': 'VirtualLocation', 'url': `${origin}/einsatz/${mission.value.id}` },
      'description': `Arma 3 MilSim-Einsatz der EUDEF${mission.value.map.name ? ` auf ${mission.value.map.name}` : ''}.`,
      'image': [mapImage.value ?? `${origin}${OG_IMAGE_PATH}`],
      'organizer': { '@type': 'Organization', 'name': 'European Defence Force', 'url': `${origin}/` },
      'isAccessibleForFree': true,
    }),
  }],
})

// Uhr erst im Browser, damit Server- und Browser-HTML gleich bleiben
const now = ref<number | null>(null)
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  now.value = Date.now()
  timer = setInterval(() => (now.value = Date.now()), 1000)
})
onBeforeUnmount(() => clearInterval(timer))
const pad = (n: number) => String(n).padStart(2, '0')
const phase = computed(() => {
  const t = now.value ?? 0
  // Beendet entscheidet der Server (Leitung oder automatisch); über das geplante Ende hinaus läuft sie weiter
  if (mission.value.over) return 'over'
  if (now.value !== null ? t >= new Date(mission.value.startsAt).getTime() : mission.value.running) return 'running'
  return 'upcoming'
})
const countdown = computed(() => {
  if (now.value === null) return '–'
  const diff = Math.max(0, new Date(mission.value.startsAt).getTime() - now.value)
  return `${Math.floor(diff / 864e5)}T ${pad(Math.floor(diff / 36e5) % 24)}:${pad(Math.floor(diff / 6e4) % 60)}:${pad(Math.floor(diff / 1e3) % 60)}`
})

const mapFailed = ref(false)
const heroImage = computed(() => mission.value.map.image || mapArtUrl(mission.value.map.name || 'Karte', mission.value.map.biome, 1440, 480))
const briefing = computed(() => [
  { key: 'lage', label: 'Lage', text: mission.value.briefing.lage },
  { key: 'auftrag', label: 'Auftrag', text: mission.value.briefing.auftrag },
  { key: 'absicht', label: 'Absicht der Führung', text: mission.value.briefing.absicht },
  ...(mission.value.briefing.more ?? []),
].filter(x => x.text))

// Abschnittsnummern passen sich an, wenn kein Ablauf eingestellt ist
const sections = computed(() => ['ablauf', 'aufstellung', 'briefing', 'bedarf'].filter(k => k !== 'ablauf' || mission.value.steps.length))
const num = (k: string) => `${pad(sections.value.indexOf(k) + 1)} /`
const teamspeak = computed(() => String(config.public.teamspeakAddress ?? ''))
const discord = computed(() => String(config.public.discordInvite ?? ''))
const missionHref = computed(() => `/portal/missionen/${mission.value.id}`)
</script>

<template>
  <div class="min-h-dvh bg-bg font-sans text-[15px] leading-[1.5] text-ink">
    <SiteHeader />

    <div
      v-if="member"
      class="border-b border-line bg-accent-soft"
      data-testid="guest-member-bar"
    >
      <p class="m-0 mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-x-6 gap-y-2 px-8 py-2.5 text-[14px] text-ink-soft">
        <span><span class="mr-2.5 font-mono text-accent-text">GASTANSICHT</span>So sehen Gäste diesen Einsatz.</span>
        <NuxtLink :to="missionHref">Zur Mission &amp; slotten <EuGlyph name="arrow-right" /></NuxtLink>
      </p>
    </div>

    <!-- Kopf: Kartenbild aus 06.3 (sonst Motiv nach Gelände), abgedunkelt, mit Kartenraster -->
    <section
      class="relative overflow-hidden border-b border-line bg-bg-deep"
      data-testid="guest-hero"
    >
      <img
        :src="heroImage"
        :alt="`Karte ${mission.map.name || 'des Einsatzes'}`"
        class="absolute inset-0 h-full w-full object-cover opacity-35"
      >
      <div
        aria-hidden="true"
        class="absolute inset-0 bg-[linear-gradient(var(--line)_1px,transparent_1px),linear-gradient(90deg,var(--line)_1px,transparent_1px)] bg-size-[64px_64px] opacity-60"
      />
      <div
        aria-hidden="true"
        class="absolute inset-0 bg-[linear-gradient(180deg,rgba(11,13,16,0.55),rgba(11,13,16,0.95))]"
      />
      <div class="relative mx-auto flex max-w-[1440px] flex-wrap items-end justify-between gap-8 px-8 pb-16 pt-20">
        <div class="flex min-w-0 flex-[1_1_640px] flex-col gap-3.5">
          <span class="flex flex-wrap items-center gap-2.5">
            <EuTypeChip :type="mission.type" />
            <span class="font-mono text-[11px] tracking-[0.12em] text-accent-text">EINSATZAKTE<template v-if="mission.eventNo"> · EVENT #{{ mission.eventNo }}</template></span>
          </span>
          <h1
            class="m-0 font-display text-[clamp(44px,7vw,92px)] font-bold uppercase leading-[0.95] break-words"
            data-testid="guest-title"
          >
            {{ mission.title }}
          </h1>
          <p class="m-0 max-w-[720px] text-[clamp(18px,2vw,24px)] text-ink-soft">
            So sieht ein Einsatzabend bei uns aus, live aus dem Einsatzportal.
          </p>
          <span
            v-if="mission.dlcs.length"
            class="flex flex-wrap gap-1.5"
          >
            <span
              v-for="d in mission.dlcs"
              :key="d"
              class="rounded-xs border border-warn px-1.75 py-0.75 font-mono text-[11px] font-medium tracking-[0.1em] text-warn-text"
            >{{ d.toUpperCase() }} NÖTIG</span>
          </span>
        </div>
        <div
          class="flex flex-col gap-2 rounded-md border border-line bg-bg px-6 py-5"
          data-testid="guest-when"
        >
          <span class="font-mono text-[11px] tracking-[0.12em] text-ink-dim">BEGINN {{ when.toUpperCase() }}</span>
          <span
            v-if="phase === 'upcoming'"
            class="font-mono text-[40px] leading-[1.1] text-accent-text"
            role="timer"
            aria-label="Zeit bis Missionsbeginn"
          >{{ countdown }}</span>
          <span
            v-else
            class="font-display text-[36px] font-bold uppercase leading-[1.1]"
            :class="phase === 'running' ? 'text-accent-text' : 'text-ink-muted'"
          >{{ phase === 'running' ? 'Läuft gerade' : 'Beendet' }}</span>
          <span class="text-[13px] text-ink-muted">{{ mission.map.name || 'Karte offen' }} · bis {{ time(mission.endsAt) }} Uhr</span>
        </div>
      </div>
    </section>

    <main class="mx-auto flex max-w-[1200px] flex-col gap-20 px-8 pb-24 pt-16">
      <!-- Ablauf des Abends (Baustein „Nächste Einsätze“) -->
      <section
        v-if="mission.steps.length"
        class="flex flex-col gap-6"
        data-testid="guest-steps"
      >
        <div>
          <EuLabel class="text-accent-text">
            {{ num('ablauf') }} DER ABEND
          </EuLabel>
          <h2 class="m-0 mt-1 font-display text-[44px] font-bold uppercase leading-[1.05]">
            So läuft es ab
          </h2>
        </div>
        <ol class="m-0 grid list-none grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-px overflow-hidden rounded-md border border-line bg-line p-0">
          <li
            v-for="(st, i) in mission.steps"
            :key="i"
            class="flex flex-col gap-1.5 bg-surface-200 px-5 py-4.5"
          >
            <span class="font-mono text-[20px] text-accent-text">{{ time(st.at) }}</span>
            <span class="font-semibold">{{ st.title }}</span>
            <span
              v-if="st.text"
              class="text-[13px] text-ink-muted"
            >{{ st.text }}</span>
          </li>
        </ol>
      </section>

      <!-- Aufstellung -->
      <section
        class="flex flex-col gap-6"
        data-testid="guest-teams"
      >
        <div class="flex flex-wrap items-end justify-between gap-3">
          <div>
            <EuLabel class="text-accent-text">
              {{ num('aufstellung') }} AUFSTELLUNG
            </EuLabel>
            <h2 class="m-0 mt-1 font-display text-[44px] font-bold uppercase leading-[1.05]">
              Wer ist dabei
            </h2>
          </div>
          <span class="font-mono text-[14px] text-ink-soft">{{ mission.slots.taken }} / {{ mission.slots.total }} Slots belegt · {{ mission.yesCount }} {{ mission.yesCount === 1 ? 'Zusage' : 'Zusagen' }}</span>
        </div>
        <div
          v-if="mission.teams.length"
          class="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-4"
        >
          <article
            v-for="t in mission.teams"
            :key="t.key"
            class="flex flex-col gap-3 rounded-md border border-line bg-surface-200 px-5 py-4.5"
            data-testid="guest-team"
          >
            <div class="flex items-baseline justify-between gap-3">
              <h3 class="m-0 font-display text-[22px] font-bold uppercase leading-[1.1]">
                {{ t.name }}
              </h3>
              <span class="whitespace-nowrap font-mono text-[13px] text-ink-muted">{{ t.filled }} / {{ t.total }}</span>
            </div>
            <span class="text-[13px] text-ink-muted">{{ t.roles.join(', ') }}</span>
            <span
              class="flex flex-wrap gap-1.5"
              role="img"
              :aria-label="`${t.filled} von ${t.total} Slots belegt`"
            >
              <span
                v-for="(taken, i) in t.slots"
                :key="i"
                class="size-3.5 rounded-xs"
                :class="taken ? 'bg-accent' : 'border border-line-control'"
              />
            </span>
            <span
              v-if="t.names.length"
              class="text-[13px] text-ink-soft"
              data-testid="guest-team-names"
            >{{ t.names.join(', ') }}</span>
          </article>
        </div>
        <p
          v-else
          class="m-0 rounded-md border border-line bg-surface-200 p-5 text-ink-muted"
        >
          Die Slotliste ist noch nicht freigegeben.
        </p>
        <p class="m-0 text-[13px] text-ink-dim">
          Gefüllt heißt belegt, mit Rahmen heißt frei.<template v-if="mission.zeus">
            Zeus: {{ mission.zeus }}<template v-if="mission.builder && mission.builder !== mission.zeus">
              · Missionsbau: {{ mission.builder }}
            </template>
          </template>
        </p>
      </section>

      <!-- Briefing: nur Lage, Auftrag, Absicht -->
      <section
        class="flex flex-col gap-6"
        data-testid="guest-briefing"
      >
        <div>
          <EuLabel class="text-accent-text">
            {{ num('briefing') }} BRIEFING
          </EuLabel>
          <h2 class="m-0 mt-1 font-display text-[44px] font-bold uppercase leading-[1.05]">
            Die Lage
          </h2>
        </div>
        <div
          v-if="briefing.length"
          class="grid grid-cols-[repeat(auto-fit,minmax(320px,1fr))] gap-8"
        >
          <div
            v-for="x in briefing"
            :key="x.key"
          >
            <EuLabel>{{ x.label.toUpperCase() }}</EuLabel>
            <p class="m-0 mt-1.5 whitespace-pre-line text-[17px] text-ink-soft">
              {{ x.text }}
            </p>
          </div>
        </div>
        <p
          v-else
          class="m-0 text-ink-muted"
        >
          Das Briefing steht noch aus.
        </p>
        <figure
          v-if="mission.mapPreview && !mapFailed"
          class="m-0 flex max-w-2xl flex-col gap-2"
          data-testid="guest-map"
        >
          <EuLabel>LAGEKARTE</EuLabel>
          <img
            :src="mission.mapPreview"
            alt="Lagekarte der Mission"
            loading="lazy"
            class="block w-full rounded-md border border-line"
            @error="mapFailed = true"
          >
        </figure>
        <p class="m-0 text-[13px] text-ink-dim">
          Durchführung im Detail, Funk und {{ mission.mapPreview ? 'die Live-Karte' : 'Lagekarten' }} gibt es nur für Mitglieder.
        </p>
      </section>

      <!-- Was du brauchst + Einstieg -->
      <section
        class="flex flex-wrap gap-6"
        data-testid="guest-join"
      >
        <div class="flex min-w-0 flex-[1_1_520px] flex-col gap-3.5 rounded-md border border-line bg-surface-200 p-6">
          <EuLabel class="text-accent-text">
            {{ num('bedarf') }} WAS DU BRAUCHST
          </EuLabel>
          <ul class="m-0 flex list-none flex-col gap-2.5 p-0">
            <li class="flex flex-wrap justify-between gap-3 border-b border-line pb-2.5">
              <span>Arma 3 und unser Modset</span><span class="text-[13px] text-ink-muted">richten wir beim Techcheck ein</span>
            </li>
            <li
              class="flex flex-wrap justify-between gap-3"
              :class="teamspeak ? 'border-b border-line pb-2.5' : ''"
            >
              <span>DLCs</span>
              <span
                v-if="mission.dlcs.length"
                class="font-mono text-[13px] text-warn-text"
              >{{ mission.dlcs.join(', ').toUpperCase() }}</span>
              <span
                v-else
                class="text-[13px] text-ink-muted"
              >für diesen Einsatz keine</span>
            </li>
            <li
              v-if="teamspeak"
              class="flex flex-wrap justify-between gap-3"
            >
              <span>TeamSpeak</span><span class="font-mono text-[13px] text-ink-soft">{{ teamspeak }}</span>
            </li>
          </ul>
        </div>
        <div class="flex flex-[1_1_420px] flex-col justify-center gap-3.5 rounded-md border border-line bg-bg-deep p-6">
          <template v-if="member">
            <h2 class="m-0 font-display text-[32px] font-bold uppercase leading-[1.05]">
              Du bist Mitglied
            </h2>
            <p class="m-0 text-ink-muted">
              Briefing, Funk und Slotliste findest du in der Mission.
            </p>
            <EuButton
              variant="primary"
              size="l"
              :to="missionHref"
            >
              Zur Mission &amp; slotten
            </EuButton>
          </template>
          <template v-else>
            <h2 class="m-0 font-display text-[32px] font-bold uppercase leading-[1.05]">
              Beim nächsten Mal dabei?
            </h2>
            <p class="m-0 text-ink-muted">
              Meld dich auf unserem Discord. Nach Gespräch und Techcheck slottest du selbst.
            </p>
            <EuButton
              v-if="discord"
              variant="discord"
              size="l"
              :href="discord"
              target="_blank"
              rel="noopener noreferrer"
              data-testid="guest-discord"
            >
              Discord-Server beitreten
            </EuButton>
            <NuxtLink
              :to="`/login?redirect=${encodeURIComponent(missionHref)}`"
              class="text-center text-[14px]"
            >
              Schon Mitglied? Anmelden und slotten
            </NuxtLink>
          </template>
        </div>
      </section>
    </main>

    <SiteFooter />
  </div>
</template>
