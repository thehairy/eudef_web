// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  modules: ['@nuxt/ui'],

  devtools: { enabled: true },

  app: {
    head: {
      htmlAttrs: { lang: 'de' },
      title: 'EUDEF · European Defence Force',
      link: [{ rel: 'icon', type: 'image/png', href: '/favicon.png' }],
    },
  },

  css: ['~/assets/css/main.css'],

  /** Das Design System kennt nur Dunkel. */
  colorMode: {
    preference: 'dark',
    fallback: 'dark',
  },

  ui: {
    theme: {
      colors: ['primary', 'neutral', 'warning', 'error', 'success'],
    },
  },

  runtimeConfig: {
    /** NUXT_DATABASE_URL */
    databaseUrl: 'mysql://eudef:eudef@127.0.0.1:3306/eudef?allowPublicKeyRetrieval=true',
    /** Discord-Login (NUXT_DISCORD_*), siehe .env.example */
    discord: {
      clientId: '',
      clientSecret: '',
      /** EUDEF-Server */
      guildId: '',
      /** Rollen, die das Portal freischalten, kommagetrennt */
      memberRoleIds: '',
      /** Optional, für „Freischaltung erneut prüfen“ ohne neuen Login */
      botToken: '',
      apiBase: 'https://discord.com/api/v10',
      authorizeUrl: 'https://discord.com/oauth2/authorize',
    },
    session: {
      /** NUXT_SESSION_COOKIE_SECURE: nur für Tests über http auf false setzen */
      cookieSecure: true,
    },
    public: {
      /** NUXT_PUBLIC_SITE_URL, z. B. https://eudef.de – Rücksprung-Adresse für Discord */
      siteUrl: '',
      /** NUXT_PUBLIC_DISCORD_INVITE */
      discordInvite: '',
      /** NUXT_PUBLIC_TEAMSPEAK_ADDRESS */
      teamspeakAddress: '',
      /** NUXT_PUBLIC_GAMESERVER_ADDRESS, z. B. 203.0.113.5:2302 (05 Lexikon & Technik) */
      gameserverAddress: '',
      /** NUXT_PUBLIC_GAMESERVER_PASSWORD_CHANNEL: Discord-Kanal mit dem Serverpasswort, z. B. #technik */
      gameserverPasswordChannel: '',
    },
  },

  /** SSR nur für die öffentliche Seite; das Portal hinter dem Login rendert im Browser. */
  routeRules: {
    '/portal': { ssr: false },
    '/portal/**': { ssr: false },
    '/login': { ssr: false },
  },

  compatibilityDate: '2026-12-01',

  nitro: {
    preset: 'node-server',
    /** Hintergrund-Jobs (server/tasks): Zufallsverteilung zum Missionsbeginn (MI-25) */
    experimental: { tasks: true },
    scheduledTasks: { '* * * * *': ['missions:autoassign'] },
  },

  typescript: {
    strict: true,
    typeCheck: false,
  },

  /**
   * Schriften kommen als npm-Pakete (@fontsource, eingebunden in main.css) und werden von uns selbst
   * ausgeliefert: keine Anfrage an Google Fonts, weder beim Build noch im Browser (DSGVO).
   */
  fonts: {
    providers: { google: false, googleicons: false, bunny: false, fontshare: false, fontsource: false, adobe: false },
  },

  /** Icons lokal bündeln statt zur Laufzeit von der Iconify-API zu laden. */
  icon: {
    serverBundle: { collections: ['lucide'] },
    clientBundle: { scan: true },
  },
})
