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
  { title: 'Unkomplizierter Einstieg', text: 'Keine Bewerbungsschreiben. Erstes Gespräch & Techcheck auf Discord oder Fr/Sa von 16:30–18:00 Uhr auf dem TeamSpeak. Erstmal mitspielen, danach entscheiden.' },
  { title: 'Anfänger & Veteranen', text: 'Umfangreiches eigenes Lexikon mit Guides zu ACE, ACRE und Performance-Optimierung – für einen reibungslosen Start.', link: { to: '/portal/lexikon', label: 'Zum Lexikon →' }, id: 'lexikon' },
]

const tech = [
  { code: 'SRV', text: 'Eigener dedizierter Gameserver' },
  { code: 'DLC', text: 'Keine Pflicht-DLCs bei Hauptevents' },
  { code: 'SYN', text: 'Modset-Preset & Sync-Anleitung im Panel' },
]

const coreMods = ['ACE', 'ACRE', 'RHS', 'NIArms', 'Simplex', 'EUFOR Mod']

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
    class="c-ink"
    style="min-height: 100vh; background: var(--bg); font-family: var(--font-sans); font-size: 16px; line-height: 1.55"
  >
    <SiteHeader
      links
      sticky
    />

    <main>
      <!-- HERO -->
      <section
        class="hero-bg"
        style="position: relative; overflow: hidden; border-bottom: 1px solid var(--line)"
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
        <div style="position: relative; z-index: 1; max-width: 1440px; margin: 0 auto; padding: 128px 32px 72px; box-sizing: border-box">
          <p style="margin: 0 0 20px; font-family: var(--font-mono); font-size: 13px; letter-spacing: 0.12em; color: var(--accent-text)">
            // ARMA 3 · MILSIM-CLAN · GEGRÜNDET 11/2023
          </p>
          <h1
            class="pt-display m-0"
            style="font-size: clamp(48px, 7vw, 92px); line-height: 0.95; letter-spacing: 0.02em; max-width: 960px"
          >
            European Defence Force
          </h1>
          <p
            class="c-soft fw-600"
            style="margin: 14px 0 0; font-family: var(--font-display); font-size: clamp(24px, 3vw, 36px); line-height: 1.15; max-width: 820px"
          >
            Taktisches MilSim mit Fokus auf Spielspaß.
          </p>
          <p
            class="c-muted"
            style="margin: 24px 0 0; font-size: 18px; max-width: 640px"
          >
            Fiktive Kampagnen weltweit. Dynamische Zeus-Missionen. Keine schriftliche Bewerbung – werde Teil einer eingespielten Gemeinschaft.
          </p>
          <div
            class="pt-wrap g-12"
            style="margin-top: 36px"
          >
            <a
              v-if="config.public.discordInvite"
              :href="discordHref"
              target="_blank"
              rel="noopener noreferrer"
              style="display: inline-flex; align-items: center; gap: 10px; min-height: 52px; padding: 0 26px; border-radius: 4px; background: var(--accent); color: var(--bg); font-weight: 600; font-size: 16px; text-decoration: none"
            >Jetzt auf Discord melden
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
              ><path d="M5 12h14M13 6l6 6-6 6" /></svg></a>
            <a
              href="#einsaetze"
              style="display: inline-flex; align-items: center; min-height: 52px; padding: 0 26px; border-radius: 4px; border: 1px solid var(--line-strong); background: rgba(22,25,32,0.7); color: var(--ink); font-weight: 600; font-size: 16px; text-decoration: none"
            >Nächste Missionen ansehen</a>
          </div>
        </div>
        <!-- Info-Leiste -->
        <div style="position: relative; z-index: 1; max-width: 1440px; margin: 0 auto; padding: 0 32px 56px; box-sizing: border-box">
          <dl
            class="m-0"
            style="display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); border: 1px solid var(--line); border-radius: 4px; background: rgba(22,25,32,0.88)"
          >
            <div
              v-for="(f, i) in facts"
              :key="f.label"
              :style="`padding: 18px 22px; ${i < facts.length - 1 ? 'border-right: 1px solid var(--line)' : ''}`"
            >
              <dt
                class="pt-label c-dim"
                style="text-transform: uppercase"
              >
                {{ f.label }}
              </dt>
              <dd
                class="fw-600"
                style="margin: 6px 0 0"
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
        style="max-width: 1440px; margin: 0 auto; padding: 96px 32px 0; box-sizing: border-box; scroll-margin-top: 80px"
      >
        <div
          class="pt-wrap g-16"
          style="align-items: flex-end; justify-content: space-between; margin-bottom: 32px"
        >
          <div>
            <p style="margin: 0 0 8px; font-family: var(--font-mono); font-size: 12px; letter-spacing: 0.14em; color: var(--accent-text)">
              01 / NÄCHSTE EINSÄTZE
            </p>
            <h2
              class="pt-display m-0"
              style="font-size: 44px; line-height: 1"
            >
              Live aus dem Einsatzportal
            </h2>
          </div>
          <NuxtLink
            to="/portal/missionen"
            style="font-size: 14px; font-weight: 600; text-decoration: none; padding: 10px 0"
          >
            Alle Missionen im Panel →
          </NuxtLink>
        </div>
        <div
          v-if="missions.length"
          class="g-20"
          style="display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr))"
          data-testid="missions"
        >
          <article
            v-for="m in missions"
            :key="m.id"
            class="eu-card pt-col"
          >
            <div
              class="pt-divider pt-flex pt-center g-8"
              style="justify-content: space-between; padding: 16px 20px"
            >
              <span class="pt-wrap g-6"><span style="font-family: var(--font-mono); font-size: 11px; font-weight: 500; letter-spacing: 0.1em; padding: 4px 8px; border-radius: 2px; background: var(--accent); color: var(--bg)">{{ (TYPE_LABEL[m.type] ?? m.type).toUpperCase() }}</span><span
                v-for="d in m.dlcs"
                :key="d"
                class="eu-mono c-warn t-11 fw-500"
                style="letter-spacing: 0.1em; padding: 3px 7px; border-radius: 2px; border: 1px solid var(--warn)"
              >{{ d.toUpperCase() }} NÖTIG</span></span>
              <span
                class="eu-mono c-soft t-13"
                style="white-space: nowrap"
              >{{ when(m.startsAt) }}</span>
            </div>
            <div
              class="pt-col g-16"
              style="padding: 20px; flex-grow: 1"
            >
              <h3
                class="pt-display m-0"
                style="font-size: 28px; line-height: 1.05"
              >
                {{ m.title }}
              </h3>
              <dl
                class="t-14 m-0"
                style="display: grid; grid-template-columns: 120px 1fr; gap: 6px 12px"
              >
                <dt class="c-dim">
                  Karte
                </dt><dd class="m-0">
                  {{ m.map || '–' }}
                </dd>
                <dt class="c-dim">
                  Hauptzeus
                </dt><dd class="m-0">
                  {{ m.zeus ?? '–' }}
                </dd>
                <dt class="c-dim">
                  Missionsbauer
                </dt><dd class="m-0">
                  {{ m.builder ?? '–' }}
                </dd>
              </dl>
              <div style="margin-top: auto">
                <div
                  class="t-13 pt-flex"
                  style="justify-content: space-between; margin-bottom: 8px"
                >
                  <span class="c-muted">Freigegebene Slots</span><span class="eu-mono">{{ m.slots.taken }} / {{ m.slots.total }} belegt</span>
                </div>
                <div style="height: 6px; background: var(--line); border-radius: 3px">
                  <div :style="`width: ${pct(m)}%; height: 6px; border-radius: 3px; background: var(--accent)`" />
                </div>
              </div>
              <NuxtLink
                :to="`/portal/missionen/${m.id}`"
                style="display: flex; align-items: center; justify-content: center; min-height: 44px; border-radius: 4px; border: 1px solid var(--accent); color: var(--accent-text); font-weight: 600; font-size: 14px; text-decoration: none"
              >
                Zum Briefing &amp; Slotten
              </NuxtLink>
            </div>
          </article>
        </div>
        <p
          v-else
          class="eu-card c-soft m-0"
          style="padding: 24px"
          data-testid="missions-empty"
        >
          Gerade ist keine Mission veröffentlicht. Gespielt wird freitags und samstags ab 19:00 Uhr – schau auf unserem Discord vorbei.
        </p>
      </section>

      <!-- ÜBER UNS -->
      <section
        id="ueber"
        style="max-width: 1440px; margin: 0 auto; padding: 112px 32px 0; box-sizing: border-box; scroll-margin-top: 80px"
      >
        <p style="margin: 0 0 8px; font-family: var(--font-mono); font-size: 12px; letter-spacing: 0.14em; color: var(--accent-text)">
          02 / ÜBER EUDEF
        </p>
        <h2
          class="pt-display"
          style="margin: 0 0 32px; font-size: 44px; line-height: 1"
        >
          Unser Konzept
        </h2>
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 1px; background: var(--line); border: 1px solid var(--line); border-radius: 4px; overflow: hidden">
          <div
            v-for="(c, i) in concept"
            :id="c.id"
            :key="c.title"
            class="pt-col"
            style="background: var(--surface-200); padding: 32px 28px; gap: 14px; scroll-margin-top: 80px"
          >
            <div
              class="pt-flex pt-center"
              style="justify-content: space-between"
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
              <span class="eu-mono c-dim t-12">0{{ i + 1 }}</span>
            </div>
            <h3
              class="pt-display m-0"
              style="font-size: 24px"
            >
              {{ c.title }}
            </h3>
            <p class="c-muted t-15 m-0">
              {{ c.text }}
            </p>
            <NuxtLink
              v-if="c.link"
              :to="c.link.to"
              style="font-size: 14px; font-weight: 600; text-decoration: none; padding: 6px 0; color: var(--accent-text)"
            >
              {{ c.link.label }}
            </NuxtLink>
          </div>
        </div>
      </section>

      <!-- TECHNIK -->
      <section
        id="technik"
        style="max-width: 1440px; margin: 0 auto; padding: 112px 32px 0; box-sizing: border-box; scroll-margin-top: 80px"
      >
        <div
          class="pt-wrap"
          style="gap: 48px"
        >
          <div style="flex: 1 1 380px; min-width: 0">
            <p style="margin: 0 0 8px; font-family: var(--font-mono); font-size: 12px; letter-spacing: 0.14em; color: var(--accent-text)">
              03 / MODSET &amp; TECHNIK
            </p>
            <h2
              class="pt-display"
              style="margin: 0 0 20px; font-size: 44px; line-height: 1"
            >
              Flüssige Events,<br>schlankes Modset
            </h2>
            <p
              class="c-muted m-0"
              style="max-width: 520px"
            >
              Unsere Einsätze laufen auf einem eigenen dedizierten Gameserver. Bei Hauptevents setzen wir keine DLCs voraus – das Modset bekommst du als Preset direkt aus dem Missions-Briefing.
            </p>
            <ul
              class="pt-col"
              style="list-style: none; margin: 28px 0 0; padding: 0; gap: 1px; background: var(--line); border: 1px solid var(--line); border-radius: 4px; overflow: hidden"
            >
              <li
                v-for="t in tech"
                :key="t.code"
                class="pt-flex pt-center"
                style="gap: 14px; padding: 16px 18px; background: var(--surface-200)"
              >
                <span style="font-family: var(--font-mono); font-size: 12px; color: var(--accent-text)">{{ t.code }}</span><span>{{ t.text }}</span>
              </li>
            </ul>
          </div>
          <div
            class="eu-card"
            style="flex: 1 1 420px; min-width: 0; padding: 28px"
          >
            <p
              class="eu-mono c-dim t-12"
              style="margin: 0 0 18px; letter-spacing: 0.12em"
            >
              KERN-MODS
            </p>
            <div class="pt-wrap g-10">
              <span
                v-for="mod in coreMods"
                :key="mod"
                class="eu-mono t-15 fw-500"
                style="padding: 10px 16px; border: 1px solid var(--line-strong); border-radius: 3px; background: var(--bg)"
              >{{ mod }}</span>
              <span style="font-family: var(--font-mono); font-size: 15px; font-weight: 500; padding: 9px 15px; border: 2px solid var(--accent); border-radius: 3px; color: var(--accent-text); background: var(--bg)">EUDEF-Mods</span>
            </div>
            <p
              class="c-dim t-14"
              style="margin: 24px 0 0"
            >
              Vollständige Liste und Versionsstände im Member-Panel unter „Lexikon &amp; Technik“.
            </p>
          </div>
        </div>
      </section>
    </main>

    <!-- FOOTER -->
    <footer style="margin-top: 128px; border-top: 1px solid var(--line); background: var(--bg-deep)">
      <div style="max-width: 1440px; margin: 0 auto; padding: 56px 32px 32px; box-sizing: border-box; display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 40px">
        <div>
          <div class="pt-flex pt-center g-12">
            <img
              src="/img/logo/eudef-emblem-hd.webp"
              alt=""
              width="56"
              height="56"
              style="display: block; width: 56px; height: 56px"
            >
            <p
              class="m-0"
              style="font-family: var(--font-display); font-weight: 700; font-size: 26px; letter-spacing: 0.08em"
            >
              EUDEF
            </p>
          </div>
          <p
            class="c-muted t-14"
            style="margin: 6px 0 0"
          >
            European Defence Force – deutscher Arma 3 MilSim-Clan seit November 2023.
          </p>
        </div>
        <div>
          <p
            class="pt-label c-dim"
            style="margin: 0 0 14px"
          >
            KONTAKT
          </p>
          <dl class="t-14 pt-col m-0 g-10">
            <div>
              <dt class="c-dim">
                Discord
              </dt>
              <dd style="margin: 2px 0 0">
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
              <dt class="c-dim">
                TeamSpeak
              </dt>
              <dd
                class="eu-mono t-13"
                style="margin: 2px 0 0"
              >
                {{ config.public.teamspeakAddress || '–' }}
              </dd>
            </div>
          </dl>
        </div>
        <div>
          <p
            class="pt-label c-dim"
            style="margin: 0 0 14px"
          >
            SPRECHZEITEN
          </p>
          <p class="t-14 m-0">
            Fr &amp; Sa · 16:30–18:00 Uhr<br><span class="c-muted">Kennenlernen &amp; Techcheck auf dem TeamSpeak</span>
          </p>
        </div>
        <nav aria-label="Footer">
          <p
            class="pt-label c-dim"
            style="margin: 0 0 14px"
          >
            LINKS
          </p>
          <div class="t-14 pt-col g-4">
            <a
              href="#lexikon"
              style="text-decoration: none; padding: 4px 0"
            >Lexikon</a>
            <NuxtLink
              :to="portalHref"
              style="text-decoration: none; padding: 4px 0"
            >{{ loginLabel }}</NuxtLink>
            <NuxtLink
              to="/impressum"
              style="text-decoration: none; padding: 4px 0"
            >Impressum</NuxtLink>
            <NuxtLink
              to="/datenschutz"
              style="text-decoration: none; padding: 4px 0"
            >Datenschutz</NuxtLink>
          </div>
        </nav>
      </div>
      <div
        class="c-dim t-12 pt-wrap g-12"
        style="max-width: 1440px; margin: 0 auto; padding: 20px 32px 32px; box-sizing: border-box; border-top: 1px solid var(--line); justify-content: space-between"
      >
        <span>© {{ new Date().getFullYear() }} EUDEF – European Defence Force</span>
        <span>Community-Projekt. Arma 3 ist eine Marke von Bohemia Interactive.</span>
      </div>
    </footer>
  </div>
</template>
