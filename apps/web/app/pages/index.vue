<script setup lang="ts">
/*
 * Öffentliche Landingpage aus Bausteinen (Editor 06.10 Landingpage). Optik wie EUDEF-Paket/1-Demo/Boards/Main.dc.html,
 * serverseitig gerendert. Ohne Datenbank erscheint der Startstand der Bausteine.
 */
import { defaultLandingPage, type LandingBackground, type LandingBlock } from '@eudef/domain'
import { landingMenu, type LandingLiveData, type LandingSources } from '~/utils/landing'

// „Arma 3 MilSim“ steht vorn im Titel: danach suchen Spieler (SEO), der Name allein findet nur, wer uns schon kennt
const TITLE = 'EUDEF · Arma 3 MilSim-Clan | European Defence Force'
const DESCRIPTION = 'Deutscher Arma 3 MilSim-Clan: taktisches MilSim mit Fokus auf Spielspaß. Fiktive Kampagnen, dynamische Zeus-Missionen, keine schriftliche Bewerbung.'
useSeoMeta({
  title: TITLE,
  description: DESCRIPTION,
  ogTitle: TITLE,
  ogDescription: 'Taktisches Arma 3 MilSim mit Fokus auf Spielspaß. Fiktive Kampagnen, dynamische Zeus-Missionen, Einstieg ohne Bewerbung.',
  ogType: 'website',
})

const config = useRuntimeConfig()
// Strukturierte Daten (schema.org) für Suchmaschinen: wer wir sind, Logo, Discord
const origin = useSiteOrigin()
useHead({
  script: [{
    type: 'application/ld+json',
    innerHTML: JSON.stringify({
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'Organization',
          '@id': `${origin}/#organization`,
          'name': 'European Defence Force',
          'alternateName': 'EUDEF',
          'url': `${origin}/`,
          'logo': `${origin}/img/logo/eudef-emblem.png`,
          'description': DESCRIPTION,
          'foundingDate': '2023-11',
          'sameAs': [config.public.discordInvite].filter(Boolean),
        },
        {
          '@type': 'WebSite',
          '@id': `${origin}/#website`,
          'name': 'EUDEF · European Defence Force',
          'url': `${origin}/`,
          'inLanguage': 'de-DE',
          'publisher': { '@id': `${origin}/#organization` },
        },
      ],
    }),
  }],
})
const { me, refresh } = useAuth()
// „Zum Portal“ statt „Member-Login“, wenn angemeldet; die Seite bleibt ohne Datenbank benutzbar
await useAsyncData('landing:me', () => refresh().catch(() => null))
const [{ data: page }, { data: missions }, { data: featured }, { data: live }] = await Promise.all([
  useFetch<{ blocks: LandingBlock[], bg?: LandingBackground }>('/api/public/landing', { default: () => ({ blocks: defaultLandingPage().blocks, bg: defaultLandingPage().bg }) }),
  useFetch('/api/public/missions', { default: () => [] }),
  // Im Modset-Editor für die Landingpage markierte Mods, Beschreibung aus dem Steam Workshop (vom Server geholt)
  useFetch('/api/public/featured-mods', { default: () => [] }),
  useFetch<LandingLiveData>('/api/public/landing-live', { default: () => ({ org: [], online: null }) }),
])

const blocks = computed(() => page.value.blocks)
const bg = computed(() => page.value.bg ?? defaultLandingPage().bg)
const src = computed<LandingSources>(() => ({ missions: missions.value, featured: featured.value, live: live.value }))
const menu = computed(() => landingMenu(blocks.value))

const loggedIn = computed(() => !!me.value && me.value.state !== 'anonymous')
const discordHref = computed(() => config.public.discordInvite || '#')
const portalHref = '/portal'
const loginLabel = computed(() => (loggedIn.value ? 'Zum Portal' : 'Member-Login'))
</script>

<template>
  <div
    class="text-ink min-h-[100vh] bg-bg font-sans text-[16px] leading-[1.55]"
    :class="{ 'lfx-reveal': bg.reveal, 'lfx-glass': bg.glass && bg.fx !== 'none' }"
    data-landing-root
  >
    <LandingBackdrop :bg="bg" />
    <SiteHeader
      links
      sticky
      :menu="menu"
    />

    <main class="relative z-1">
      <LandingBlocks
        :blocks="blocks"
        :src="src"
      />
    </main>

    <footer class="relative z-1 mt-32 border-t border-t-line bg-bg-deep">
      <div class="max-w-[1440px] my-0 mx-auto px-8 pt-14 pb-8 box-border grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-10">
        <div>
          <div class="flex items-center gap-3">
            <img
              class="block w-14 h-14"
              src="/img/logo/eudef-emblem-hd.webp"
              alt="EUDEF-Emblem"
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
            <NuxtLink
              class="no-underline py-1 px-0"
              to="/portal/lexikon"
            >Lexikon</NuxtLink>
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
