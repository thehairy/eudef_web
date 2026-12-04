<script setup lang="ts">
/*
 * Öffentliche Landingpage (Board „Landingpage“), serverseitig gerendert.
 * Ersetzt die bisherige Seite unter derselben Domain.
 */
useSeoMeta({
  title: 'EUDEF · European Defence Force',
  description: 'Deutscher Arma 3 MilSim-Clan: taktisches MilSim mit Fokus auf Spielspaß. Fiktive Kampagnen, dynamische Zeus-Missionen, keine schriftliche Bewerbung.',
  ogTitle: 'EUDEF · European Defence Force',
  ogDescription: 'Taktisches MilSim mit Fokus auf Spielspaß.',
  ogType: 'website',
})

const config = useRuntimeConfig()
const { me, refresh } = useAuth()
// „Zum Portal“ statt „Member-Login“, wenn angemeldet; die Seite bleibt ohne Datenbank benutzbar
await useAsyncData('landing:me', () => refresh().catch(() => null))
const { data: missions } = await useFetch('/api/public/missions', { default: () => [] })

const loggedIn = computed(() => !!me.value && me.value.state !== 'anonymous')

const TYPE_LABEL: Record<string, string> = {
  main_event: 'Hauptevent',
  off_duty: 'Offduty',
  drill: 'Manöver',
  training: 'Ausbildung',
}

const dayFmt = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' })
const timeFmt = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit' })
function when(value: string | Date) {
  const d = new Date(value)
  return `${dayFmt.format(d).replace(',', '').toUpperCase()} · ${timeFmt.format(d)}`
}

const facts = [
  { label: 'Spielzeiten', value: 'Fr & Sa ab 19:00 Uhr' },
  { label: 'Stärke', value: '20–25 aktive Spieler' },
  { label: 'Voraussetzung', value: 'Keine DLCs nötig' },
  { label: 'Einstieg', value: 'Direktes Kennenlernen & Techcheck' },
]

const concept = [
  { title: 'Erfahrene Gemeinschaft', text: 'Gegründet im November 2023 aus zwei etablierten Clans, die seit 2020 bzw. 2021 bestehen. Strukturierte Gruppen und Trupps bei 20–25 aktiven Mitgliedern.' },
  { title: 'Dynamisches MilSim', text: 'Eigene Missionen aus dem 3DEN-Editor, live gesteuert durch einen eventleitenden Zeus. Realistischer Simulationsgrad gepaart mit echtem Spielspaß.' },
  { title: 'Unkomplizierter Einstieg', text: 'Keine Bewerbungsschreiben. Erstes Gespräch & Techcheck auf Discord oder Fr/Sa von 16:30–18:00 Uhr auf dem TeamSpeak. Erstmal mitspielen, danach entscheiden.' },
  { title: 'Anfänger & Veteranen', text: 'Umfangreiches eigenes Lexikon mit Guides zu ACE, ACRE und Performance-Optimierung – für einen reibungslosen Start.', link: { to: '/portal/lexikon', label: 'Zum Lexikon →' } },
]

const tech = [
  { code: 'SRV', text: 'Eigener dedizierter Gameserver' },
  { code: 'DLC', text: 'Keine Pflicht-DLCs bei Hauptevents' },
  { code: 'SYN', text: 'Modset-Preset & Sync-Anleitung im Panel' },
]

const coreMods = ['ACE', 'ACRE', 'RHS', 'NIArms', 'Simplex', 'EUFOR Mod', 'EUDEF-Mods']
</script>

<template>
  <div class="flex min-h-dvh flex-col">
    <SiteHeader links />

    <main class="flex-1">
      <!-- Hero -->
      <section class="border-b border-line">
        <div class="mx-auto flex max-w-(--content-max) flex-col gap-6 px-4 py-16 sm:px-8 md:py-24">
          <p class="type-label tracking-[0.14em] text-accent-text">
            // ARMA 3 · MILSIM-CLAN · GEGRÜNDET 11/2023
          </p>
          <h1 class="type-display-hero text-[clamp(40px,7vw,92px)] uppercase">
            European Defence Force
          </h1>
          <p class="type-subline text-[clamp(22px,3vw,36px)] text-ink-soft">
            Taktisches MilSim mit Fokus auf Spielspaß.
          </p>
          <p class="max-w-[60ch] type-body-l text-ink-soft">
            Fiktive Kampagnen weltweit. Dynamische Zeus-Missionen. Keine schriftliche Bewerbung – werde Teil einer eingespielten Gemeinschaft.
          </p>
          <div class="flex flex-wrap gap-3">
            <DiscordButton
              v-if="config.public.discordInvite"
              :href="config.public.discordInvite"
              label="Jetzt auf Discord melden"
              size="l"
              external
            />
            <UButton
              to="#einsaetze"
              size="xl"
              variant="outline"
              color="neutral"
              label="Nächste Missionen ansehen"
            />
            <UButton
              to="/portal"
              size="xl"
              :label="loggedIn ? 'Zum Portal' : 'Member-Login'"
            />
          </div>
          <dl class="mt-6 grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-px overflow-hidden rounded-md border border-line bg-line">
            <div
              v-for="f in facts"
              :key="f.label"
              class="bg-surface-100 p-4"
            >
              <dt class="type-label text-ink-dim">
                {{ f.label }}
              </dt>
              <dd class="mt-1 type-body font-semibold">
                {{ f.value }}
              </dd>
            </div>
          </dl>
        </div>
      </section>

      <!-- Nächste Einsätze -->
      <section
        id="einsaetze"
        class="scroll-mt-24 border-b border-line"
      >
        <div class="mx-auto flex max-w-(--content-max) flex-col gap-6 px-4 py-16 sm:px-8">
          <div class="flex flex-wrap items-end gap-4">
            <div>
              <p class="type-label text-accent-text">
                01 / NÄCHSTE EINSÄTZE
              </p>
              <h2 class="mt-1 type-heading-xl uppercase">
                Live aus dem Einsatzportal
              </h2>
            </div>
            <NuxtLink
              to="/portal/missionen"
              class="ml-auto type-body-s text-accent-text hover:underline"
            >
              Alle Missionen im Panel →
            </NuxtLink>
          </div>

          <div
            v-if="missions.length"
            class="grid grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-4"
            data-testid="missions"
          >
            <article
              v-for="m in missions"
              :key="m.id"
              class="flex flex-col gap-4 rounded-md border border-line bg-surface-200 p-5"
            >
              <div class="flex flex-wrap gap-2">
                <span class="rounded-xs border border-line-strong px-1.5 py-0.5 type-tag text-ink-soft">{{ TYPE_LABEL[m.type] ?? m.type }}</span>
                <span
                  v-for="d in m.dlcs"
                  :key="d"
                  class="rounded-xs border border-warn px-1.5 py-0.5 type-tag text-warn-text"
                >{{ d }} nötig</span>
              </div>
              <div>
                <p class="type-data text-ink-muted">
                  {{ when(m.startsAt) }}
                </p>
                <h3 class="mt-1 type-heading-m uppercase">
                  {{ m.title }}
                </h3>
              </div>
              <dl class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 type-body-s">
                <dt class="text-ink-muted">
                  Karte
                </dt>
                <dd>{{ m.map || '–' }}</dd>
                <dt class="text-ink-muted">
                  Hauptzeus
                </dt>
                <dd>{{ m.zeus ?? '–' }}</dd>
                <dt class="text-ink-muted">
                  Missionsbauer
                </dt>
                <dd>{{ m.builder ?? '–' }}</dd>
              </dl>
              <div>
                <div class="flex justify-between type-caption text-ink-muted">
                  <span>Freigegebene Slots</span>
                  <span class="type-data">{{ m.slots.taken }} / {{ m.slots.total }} belegt</span>
                </div>
                <UProgress
                  class="mt-1"
                  :model-value="m.slots.total ? Math.round((m.slots.taken / m.slots.total) * 100) : 0"
                  size="sm"
                />
              </div>
              <UButton
                :to="`/portal/missionen/${m.id}`"
                variant="outline"
                color="neutral"
                class="mt-auto self-start"
                label="Zum Briefing & Slotten"
              />
            </article>
          </div>
          <p
            v-else
            class="rounded-md border border-line bg-surface-100 p-6 type-body text-ink-soft"
            data-testid="missions-empty"
          >
            Gerade ist keine Mission veröffentlicht. Gespielt wird freitags und samstags ab 19:00 Uhr – schau auf unserem Discord vorbei.
          </p>
        </div>
      </section>

      <!-- Über uns -->
      <section
        id="ueber-uns"
        class="scroll-mt-24 border-b border-line"
      >
        <div class="mx-auto flex max-w-(--content-max) flex-col gap-6 px-4 py-16 sm:px-8">
          <div>
            <p class="type-label text-accent-text">
              02 / ÜBER EUDEF
            </p>
            <h2 class="mt-1 type-heading-xl uppercase">
              Unser Konzept
            </h2>
          </div>
          <div class="grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-4">
            <article
              v-for="(c, i) in concept"
              :key="c.title"
              class="flex flex-col gap-3 rounded-md border border-line bg-surface-200 p-5"
            >
              <span class="type-data text-accent-text">0{{ i + 1 }}</span>
              <h3 class="type-heading-s uppercase">
                {{ c.title }}
              </h3>
              <p class="type-body-s text-ink-soft">
                {{ c.text }}
              </p>
              <NuxtLink
                v-if="c.link"
                :to="c.link.to"
                class="mt-auto type-body-s text-accent-text hover:underline"
              >
                {{ c.link.label }}
              </NuxtLink>
            </article>
          </div>
        </div>
      </section>

      <!-- Modset & Technik -->
      <section
        id="technik"
        class="scroll-mt-24 border-b border-line"
      >
        <div class="mx-auto flex max-w-(--content-max) flex-wrap gap-10 px-4 py-16 sm:px-8">
          <div class="flex min-w-0 flex-[1_1_320px] flex-col gap-4">
            <p class="type-label text-accent-text">
              03 / MODSET &amp; TECHNIK
            </p>
            <h2 class="type-heading-xl uppercase">
              Flüssige Events,<br>schlankes Modset
            </h2>
            <p class="type-body text-ink-soft">
              Unsere Einsätze laufen auf einem eigenen dedizierten Gameserver. Bei Hauptevents setzen wir keine DLCs voraus – das Modset
              bekommst du als Preset direkt aus dem Missions-Briefing.
            </p>
            <ul class="flex flex-col gap-3">
              <li
                v-for="t in tech"
                :key="t.code"
                class="flex items-center gap-4"
              >
                <span class="w-12 shrink-0 rounded-xs border border-line-strong py-1 text-center type-data text-accent-text">{{ t.code }}</span>
                <span class="type-body">{{ t.text }}</span>
              </li>
            </ul>
          </div>
          <div class="flex min-w-0 flex-[1_1_320px] flex-col gap-4 rounded-md border border-line bg-surface-200 p-6">
            <p class="type-label text-ink-dim">
              KERN-MODS
            </p>
            <ul class="flex flex-wrap gap-2">
              <li
                v-for="mod in coreMods"
                :key="mod"
                class="rounded-xs border border-line-strong px-2 py-1 type-data"
              >
                {{ mod }}
              </li>
            </ul>
            <p class="type-body-s text-ink-muted">
              Vollständige Liste und Versionsstände im Member-Panel unter „Lexikon &amp; Technik“.
            </p>
          </div>
        </div>
      </section>

      <!-- Kontakt -->
      <section>
        <div class="mx-auto grid max-w-(--content-max) grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-8 px-4 py-12 sm:px-8">
          <div>
            <p class="font-display text-xl font-bold tracking-[0.08em]">
              EUDEF
            </p>
            <p class="mt-2 type-body-s text-ink-soft">
              European Defence Force – deutscher Arma 3 MilSim-Clan seit November 2023.
            </p>
          </div>
          <div>
            <p class="type-label text-ink-dim">
              KONTAKT
            </p>
            <dl class="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 type-body-s">
              <dt class="text-ink-muted">
                Discord
              </dt>
              <dd>
                <a
                  v-if="config.public.discordInvite"
                  :href="config.public.discordInvite"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="text-accent-text hover:underline"
                >Einladung</a>
                <span v-else>–</span>
              </dd>
              <dt class="text-ink-muted">
                TeamSpeak
              </dt>
              <dd class="font-mono">
                {{ config.public.teamspeakAddress || '–' }}
              </dd>
            </dl>
          </div>
          <div>
            <p class="type-label text-ink-dim">
              SPRECHZEITEN
            </p>
            <p class="mt-2 type-body-s">
              Fr &amp; Sa · 16:30–18:00 Uhr
            </p>
            <p class="type-body-s text-ink-soft">
              Kennenlernen &amp; Techcheck auf dem TeamSpeak
            </p>
          </div>
        </div>
      </section>
    </main>

    <SiteFooter />
  </div>
</template>
