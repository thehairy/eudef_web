<script setup lang="ts">
/*
 * Öffentliche Landingpage, Markup und Stile aus EUDEF-Paket/1-Demo/Boards/Main.dc.html, serverseitig gerendert.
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
// Im Modset-Editor für die Landingpage markierte Mods, Beschreibung aus dem Steam Workshop (vom Server geholt)
const { data: featured } = await useFetch('/api/public/featured-mods', { default: () => [] })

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

const discordHref = computed(() => config.public.discordInvite || '#')
const portalHref = '/portal'
const loginLabel = computed(() => (loggedIn.value ? 'Zum Portal' : 'Member-Login'))
const pct = (m: { slots: { taken: number, total: number } }) => (m.slots.total ? Math.round(m.slots.taken / m.slots.total * 100) : 0)

const facts = [
  { label: 'Spielzeiten', value: 'Fr & Sa ab 19:00 Uhr' },
  { label: 'Stärke', value: '20–25 aktive Spieler' },
  { label: 'Voraussetzung', value: 'Keine DLCs nötig' },
  { label: 'Einstieg', value: 'Direktes Kennenlernen & Techcheck' },
]

const concept = [
  { title: 'Erfahrene Gemeinschaft', text: 'Gegründet im November 2023 aus zwei etablierten Clans, die seit 2020 bzw. 2021 bestehen. Strukturierte Gruppen und Trupps bei 20–25 aktiven Mitgliedern.' },
  { title: 'Dynamisches MilSim', text: 'Eigene Missionen aus dem 3DEN-Editor, live gesteuert durch einen eventleitenden Zeus. Realistischer Simulationsgrad gepaart mit echtem Spielspaß.' },
  { title: 'Unkomplizierter Einstieg', text: 'Keine Bewerbungsschreiben. Erstes Gespräch & Techcheck auf dem TeamSpeak – den Termin wählst du nach dem Discord-Login selbst. Erstmal mitspielen, danach entscheiden.' },
  { title: 'Anfänger & Veteranen', text: 'Umfangreiches eigenes Lexikon mit Guides zu ACE, ACRE und Performance-Optimierung – für einen reibungslosen Start.', link: { to: '/portal/lexikon', label: 'Zum Lexikon →' }, id: 'lexikon' },
]

const tech = [
  { code: 'SRV', text: 'Eigener dedizierter Gameserver' },
  { code: 'DLC', text: 'Keine Pflicht-DLCs bei Hauptevents' },
  { code: 'SYN', text: 'Modset-Preset & Sync-Anleitung im Panel' },
]

// Ohne markierte Mods im Modset: Liste wie in der Demo (abgeglichen mit Modset v2.0.0, 01.12.2026)
const DEMO_MODS = ['ACE', 'ACRE', 'RHS', 'CUP', 'NIArms', 'KAT Medical', 'EUFOR Mod']
const coreMods = computed(() => (featured.value.length ? featured.value.map(f => f.name) : DEMO_MODS))
const WORKSHOP = 'https://steamcommunity.com/sharedfiles/filedetails/?id='

// Hero-Video sicher stumm starten (manche Browser übernehmen muted/autoplay nicht aus dem Markup)
const flag = ref<HTMLVideoElement | null>(null)
onMounted(() => {
  const v = flag.value
  if (!v || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
  v.muted = true
  v.play().catch(() => {})
})
</script>

<template>
  <div
    id="top"
    class="text-ink min-h-[100vh] bg-bg font-sans text-[16px] leading-[1.55]"
  >
    <SiteHeader
      links
      sticky
    />

    <main>
      <!-- HERO -->
      <section
        class="hero-bg relative overflow-hidden border-b border-b-line"
      >
        <!-- Wehende EUDEF-Flagge (Video-Schleife; bei reduzierter Bewegung Standbild) -->
        <video
          ref="flag"
          class="hero-flag"
          src="/img/hero/eudef-flag.mp4"
          poster="/img/hero/eudef-flag.webp"
          autoplay
          muted
          loop
          playsinline
          preload="auto"
          disablepictureinpicture
          aria-hidden="true"
          tabindex="-1"
        />
        <img
          class="hero-flag hero-flag-still"
          src="/img/hero/eudef-flag.webp"
          alt=""
          aria-hidden="true"
        >
        <div
          class="hero-flag-fade"
          aria-hidden="true"
        />
        <div class="relative z-1 max-w-[1440px] my-0 mx-auto px-8 pt-32 pb-18 box-border">
          <p class="mx-0 mt-0 mb-5 font-mono text-[13px] tracking-[0.12em] text-accent-text">
            // ARMA 3 · MILSIM-CLAN · GEGRÜNDET 11/2023
          </p>
          <h1
            class="font-display font-bold uppercase m-0 text-[clamp(48px,7vw,92px)] leading-[0.95] tracking-[0.02em] max-w-[960px]"
          >
            European Defence Force
          </h1>
          <p
            class="text-ink-soft font-semibold mx-0 mt-3.5 mb-0 font-display text-[clamp(24px,3vw,36px)] leading-[1.15] max-w-[820px]"
          >
            Taktisches MilSim mit Fokus auf Spielspaß.
          </p>
          <p
            class="text-ink-muted mx-0 mt-6 mb-0 text-[18px] max-w-[640px]"
          >
            Fiktive Kampagnen weltweit. Dynamische Zeus-Missionen. Keine schriftliche Bewerbung – werde Teil einer eingespielten Gemeinschaft.
          </p>
          <div
            class="flex flex-wrap gap-3 mt-9"
          >
            <EuButton
              v-if="config.public.discordInvite"
              size="l"
              variant="primary"
              :href="discordHref"
              target="_blank"
              rel="noopener noreferrer"
            >
              Jetzt auf Discord melden
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              ><path d="M5 12h14M13 6l6 6-6 6" /></svg>
            </EuButton>
            <EuButton
              size="l"
              href="#einsaetze"
            >
              Nächste Missionen ansehen
            </EuButton>
          </div>
        </div>
        <!-- Info-Leiste -->
        <div class="relative z-1 max-w-[1440px] my-0 mx-auto px-8 pt-0 pb-14 box-border">
          <dl
            class="m-0 grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] border border-line rounded-md bg-[rgba(22,25,32,0.88)]"
          >
            <div
              v-for="f in facts"
              :key="f.label"
              class="border-r border-line px-5.5 py-4.5 last:border-r-0"
            >
              <EuLabel
                as="dt"
                class="uppercase"
              >
                {{ f.label }}
              </EuLabel>
              <dd
                class="font-semibold mx-0 mt-1.5 mb-0"
              >
                {{ f.value }}
              </dd>
            </div>
          </dl>
        </div>
      </section>

      <!-- NÄCHSTE EINSÄTZE -->
      <section
        id="einsaetze"
        class="max-w-[1440px] my-0 mx-auto px-8 pt-24 pb-0 box-border scroll-mt-20"
      >
        <div
          class="flex flex-wrap gap-4 items-end justify-between mb-8"
        >
          <div>
            <p class="mx-0 mt-0 mb-2 font-mono text-[12px] tracking-[0.14em] text-accent-text">
              01 / NÄCHSTE EINSÄTZE
            </p>
            <h2
              class="font-display font-bold uppercase m-0 text-[44px] leading-[1]"
            >
              Live aus dem Einsatzportal
            </h2>
          </div>
          <NuxtLink
            class="text-[14px] font-semibold no-underline py-2.5 px-0"
            to="/portal/missionen"
          >
            Alle Missionen im Panel →
          </NuxtLink>
        </div>
        <div
          v-if="missions.length"
          class="gap-5 grid grid-cols-[repeat(auto-fit,minmax(320px,1fr))]"

          data-testid="missions"
        >
          <EuCard
            v-for="m in missions"
            :key="m.id"
            as="article"
            class="flex flex-col"
          >
            <div
              class="border-b border-line flex items-center gap-2 justify-between py-4 px-5"
            >
              <span class="flex flex-wrap gap-1.5"><span class="font-mono text-[11px] font-medium tracking-[0.1em] py-1 px-2 rounded-xs bg-accent text-bg">{{ (TYPE_LABEL[m.type] ?? m.type).toUpperCase() }}</span><span
                v-for="d in m.dlcs"
                :key="d"
                class="font-mono text-warn-text text-[11px] font-medium tracking-[0.1em] py-0.75 px-1.75 rounded-xs border border-warn"
              >{{ d.toUpperCase() }} NÖTIG</span></span>
              <span
                class="font-mono text-ink-soft text-[13px] whitespace-nowrap"
              >{{ when(m.startsAt) }}</span>
            </div>
            <div
              class="flex flex-col gap-4 p-5 grow"
            >
              <h3
                class="font-display font-bold uppercase m-0 text-[28px] leading-[1.05]"
              >
                {{ m.title }}
              </h3>
              <dl
                class="text-[14px] m-0 grid grid-cols-[120px_1fr] gap-y-1.5 gap-x-3"
              >
                <dt class="text-ink-dim">
                  Karte
                </dt><dd class="m-0">
                  {{ m.map || '–' }}
                </dd>
                <dt class="text-ink-dim">
                  Hauptzeus
                </dt><dd class="m-0">
                  {{ m.zeus ?? '–' }}
                </dd>
                <dt class="text-ink-dim">
                  Missionsbauer
                </dt><dd class="m-0">
                  {{ m.builder ?? '–' }}
                </dd>
              </dl>
              <EuProgress
                class="mt-auto"
                label="Freigegebene Slots"
                :value="`${m.slots.taken} / ${m.slots.total} belegt`"
                :percent="pct(m)"
              />
              <EuButton
                variant="accent"
                class="flex"
                :to="`/portal/missionen/${m.id}`"
              >
                Zum Briefing &amp; Slotten
              </EuButton>
            </div>
          </EuCard>
        </div>
        <p
          v-else
          class="m-0 rounded-md border border-line bg-surface-200 p-6 text-ink-soft"

          data-testid="missions-empty"
        >
          Gerade ist keine Mission veröffentlicht. Gespielt wird freitags und samstags ab 19:00 Uhr – schau auf unserem Discord vorbei.
        </p>
      </section>

      <!-- ÜBER UNS -->
      <section
        id="ueber"
        class="max-w-[1440px] my-0 mx-auto px-8 pt-28 pb-0 box-border scroll-mt-20"
      >
        <p class="mx-0 mt-0 mb-2 font-mono text-[12px] tracking-[0.14em] text-accent-text">
          02 / ÜBER EUDEF
        </p>
        <h2
          class="font-display font-bold uppercase mx-0 mt-0 mb-8 text-[44px] leading-[1]"
        >
          Unser Konzept
        </h2>
        <div class="grid grid-cols-[repeat(auto-fit,minmax(280px,1fr))] gap-px bg-line border border-line rounded-md overflow-hidden">
          <div
            v-for="(c, i) in concept"
            :id="c.id"
            :key="c.title"
            class="flex flex-col bg-surface-200 py-8 px-7 gap-3.5 scroll-mt-20"
          >
            <div
              class="flex items-center justify-between"
            >
              <svg
                width="28"
                height="28"
                viewBox="0 0 24 24"
                fill="none"
                stroke="var(--accent-text)"
                stroke-width="1.75"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <template v-if="i === 0"><circle
                  cx="9"
                  cy="8"
                  r="3.5"
                /><path d="M2.5 20c0-3.6 2.9-6.5 6.5-6.5s6.5 2.9 6.5 6.5" /><circle
                  cx="17"
                  cy="9"
                  r="2.5"
                /><path d="M17 14c2.8 0 4.5 2 4.5 5" /></template>
                <template v-else-if="i === 1"><circle
                  cx="12"
                  cy="12"
                  r="8.5"
                /><circle
                  cx="12"
                  cy="12"
                  r="3"
                /><path d="M12 1.5v4M12 18.5v4M1.5 12h4M18.5 12h4" /></template>
                <path
                  v-else-if="i === 2"
                  d="M4 12.5l5 5L20 6.5"
                />
                <template v-else><path d="M4 4.5h6a2 2 0 0 1 2 2V20a1.5 1.5 0 0 0-1.5-1.5H4z" /><path d="M20 4.5h-6a2 2 0 0 0-2 2V20a1.5 1.5 0 0 1 1.5-1.5H20z" /></template>
              </svg>
              <span class="font-mono text-ink-dim text-[12px]">0{{ i + 1 }}</span>
            </div>
            <h3
              class="font-display font-bold uppercase m-0 text-[24px]"
            >
              {{ c.title }}
            </h3>
            <p class="text-ink-muted text-[15px] m-0">
              {{ c.text }}
            </p>
            <NuxtLink
              v-if="c.link"
              class="text-[14px] font-semibold no-underline py-1.5 px-0 text-accent-text"
              :to="c.link.to"
            >
              {{ c.link.label }}
            </NuxtLink>
          </div>
        </div>
      </section>

      <!-- TECHNIK -->
      <section
        id="technik"
        class="max-w-[1440px] my-0 mx-auto px-8 pt-28 pb-0 box-border scroll-mt-20"
      >
        <div
          class="flex flex-wrap gap-12"
        >
          <div class="flex-[1_1_380px] min-w-0">
            <p class="mx-0 mt-0 mb-2 font-mono text-[12px] tracking-[0.14em] text-accent-text">
              03 / MODSET &amp; TECHNIK
            </p>
            <h2
              class="font-display font-bold uppercase mx-0 mt-0 mb-5 text-[44px] leading-[1]"
            >
              Flüssige Events,<br>schlankes Modset
            </h2>
            <p
              class="text-ink-muted m-0 max-w-[520px]"
            >
              Unsere Einsätze laufen auf einem eigenen dedizierten Gameserver. Bei Hauptevents setzen wir keine DLCs voraus – das Modset bekommst du als Preset direkt aus dem Missions-Briefing.
            </p>
            <ul
              class="flex flex-col list-none mx-0 mt-7 mb-0 p-0 gap-px bg-line border border-line rounded-md overflow-hidden"
            >
              <li
                v-for="t in tech"
                :key="t.code"
                class="flex items-center gap-3.5 py-4 px-4.5 bg-surface-200"
              >
                <span class="font-mono text-[12px] text-accent-text">{{ t.code }}</span><span>{{ t.text }}</span>
              </li>
            </ul>
          </div>
          <EuCard
            as="div"
            class="flex-[1_1_420px] min-w-0 p-7"
          >
            <p
              class="font-mono text-ink-dim text-[12px] mx-0 mt-0 mb-4.5 tracking-[0.12em]"
            >
              {{ featured.length ? 'UNSERE MODS' : 'KERN-MODS' }}
            </p>
            <div class="flex flex-wrap gap-2.5">
              <span
                v-for="mod in coreMods"
                :key="mod"
                class="font-mono text-[15px] font-medium py-2.5 px-4 border border-line-strong rounded-sm bg-bg"
              >{{ mod }}</span>
              <span class="font-mono text-[15px] font-medium py-2.25 px-3.75 border-2 border-accent rounded-sm text-accent-text bg-bg">EUDEF-Mods</span>
            </div>
            <p
              class="text-ink-dim text-[14px] mx-0 mt-6 mb-0"
            >
              Vollständige Liste und Versionsstände im Member-Panel unter „Lexikon &amp; Technik“.
            </p>
          </EuCard>
        </div>
        <ul
          v-if="featured.length"
          class="mx-0 mt-10 mb-0 grid list-none grid-cols-[repeat(auto-fill,minmax(300px,1fr))] gap-4 p-0"
          data-testid="landing-featured-mods"
        >
          <li
            v-for="f in featured"
            :key="f.workshopId"
            class="flex flex-col gap-2.5 rounded-md border border-line bg-surface-200 px-5 py-4.5"
          >
            <h3 class="m-0 font-display text-[22px] leading-[1.1] font-bold uppercase">
              {{ f.name }}
            </h3>
            <p
              v-if="f.summary"
              class="m-0 flex-1 text-[14px] text-ink-muted"
            >
              {{ f.summary }}
            </p>
            <a
              :href="WORKSHOP + f.workshopId"
              target="_blank"
              rel="noopener noreferrer"
              class="self-start font-mono text-[12px] tracking-[0.06em] text-accent-text no-underline"
            >STEAM WORKSHOP ↗</a>
          </li>
        </ul>
      </section>
    </main>

    <!-- FOOTER -->
    <footer class="mt-32 border-t border-t-line bg-bg-deep">
      <div class="max-w-[1440px] my-0 mx-auto px-8 pt-14 pb-8 box-border grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-10">
        <div>
          <div class="flex items-center gap-3">
            <img
              class="block w-14 h-14"
              src="/img/logo/eudef-emblem-hd.webp"
              alt=""
              width="56"
              height="56"
            >
            <p
              class="m-0 font-display font-bold text-[26px] tracking-[0.08em]"
            >
              EUDEF
            </p>
          </div>
          <p
            class="text-ink-muted text-[14px] mx-0 mt-1.5 mb-0"
          >
            European Defence Force – deutscher Arma 3 MilSim-Clan seit November 2023.
          </p>
        </div>
        <div>
          <EuLabel
            as="p"
            class="mx-0 mt-0 mb-3.5"
          >
            KONTAKT
          </EuLabel>
          <dl class="text-[14px] flex flex-col m-0 gap-2.5">
            <div>
              <dt class="text-ink-dim">
                Discord
              </dt>
              <dd class="mx-0 mt-0.5 mb-0">
                <a
                  v-if="config.public.discordInvite"
                  :href="discordHref"
                  target="_blank"
                  rel="noopener noreferrer"
                >{{ config.public.discordInvite }}</a>
                <span v-else>–</span>
              </dd>
            </div>
            <div>
              <dt class="text-ink-dim">
                TeamSpeak
              </dt>
              <dd
                class="font-mono text-[13px] mx-0 mt-0.5 mb-0"
              >
                {{ config.public.teamspeakAddress || '–' }}
              </dd>
            </div>
          </dl>
        </div>
        <div>
          <EuLabel
            as="p"
            class="mx-0 mt-0 mb-3.5"
          >
            KENNENLERNEN &amp; TECHCHECK
          </EuLabel>
          <p class="text-[14px] m-0">
            <NuxtLink
              to="/login"
              class="text-ink underline underline-offset-3"
              data-testid="footer-booking"
            >Termin buchen</NuxtLink><br><span class="text-ink-muted">Nach dem Discord-Login Wunschtermine wählen, Gespräch auf dem TeamSpeak</span>
          </p>
        </div>
        <nav aria-label="Footer">
          <EuLabel
            as="p"
            class="mx-0 mt-0 mb-3.5"
          >
            LINKS
          </EuLabel>
          <div class="text-[14px] flex flex-col gap-1">
            <a
              class="no-underline py-1 px-0"
              href="#lexikon"
            >Lexikon</a>
            <NuxtLink
              class="no-underline py-1 px-0"
              :to="portalHref"
            >{{ loginLabel }}</NuxtLink>
            <NuxtLink
              class="no-underline py-1 px-0"
              to="/impressum"
            >Impressum</NuxtLink>
            <NuxtLink
              class="no-underline py-1 px-0"
              to="/datenschutz"
            >Datenschutz</NuxtLink>
          </div>
        </nav>
      </div>
      <div
        class="text-ink-dim text-[12px] flex flex-wrap gap-3 max-w-[1440px] my-0 mx-auto px-8 pt-5 pb-8 box-border border-t border-t-line justify-between"
      >
        <span>© {{ new Date().getFullYear() }} EUDEF – European Defence Force</span>
        <span>Community-Projekt. Arma 3 ist eine Marke von Bohemia Interactive.</span>
      </div>
    </footer>
  </div>
</template>
