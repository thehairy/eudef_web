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
      /** NUXT_PUBLIC_DISCORD_INVITE, öffentliche Einladung wie auf der bisherigen Landingpage */
      discordInvite: 'https://discord.gg/EdWaDsrp55',
      /** NUXT_PUBLIC_TEAMSPEAK_ADDRESS, wie auf der bisherigen Landingpage */
      teamspeakAddress: 'ts42.nitrado.net:12950',
      /** NUXT_PUBLIC_GAMESERVER_ADDRESS, z. B. 203.0.113.5:2302 (05 Lexikon & Technik) */
      gameserverAddress: '',
      /** NUXT_PUBLIC_GAMESERVER_PASSWORD_CHANNEL: Discord-Kanal mit dem Serverpasswort, z. B. #technik */
      gameserverPasswordChannel: '',
      /** NUXT_PUBLIC_SKILLTREE_URL: Skilltree (LMS), eingebettet unter 05.2 */
      skilltreeUrl: 'https://lms.eudef.eu',
      /**
       * Angaben für Impressum und Datenschutz (NUXT_PUBLIC_LEGAL_*), nur in der .env, nie im Repo.
       * Leer = die Seiten zeigen einen Platzhalter und den Entwurfs-Hinweis.
       */
      legal: {
        /** Verantwortliche Person bzw. Name des Vereins */
        name: '',
        /** Nur bei einem Verein: vertretungsberechtigter Vorstand */
        representative: '',
        /** Straße und Hausnummer (ladungsfähige Anschrift, kein Postfach) */
        street: '',
        /** PLZ und Ort */
        city: '',
        country: 'Deutschland',
        email: '',
        /** Optional */
        phone: '',
        /** Optional, nur bei einem eingetragenen Verein, z. B. „Amtsgericht Musterstadt, VR 12345“ */
        register: '',
        /** Standort des Rechenzentrums; genauer z. B. „Nürnberg, Deutschland“ */
        hostingLocation: 'Deutschland',
      },
    },
  },

  /** SSR nur für die öffentliche Seite; das Portal hinter dem Login rendert im Browser. */
  routeRules: {
    '/portal': { ssr: false },
    '/portal/**': { ssr: false },
    '/login': { ssr: false },
    /* Alte Adressen des Forums auf eudef.eu (abgelöst, Entscheidung 05.12.2026), damit Links und Suchtreffer weiter funktionieren */
    '/legal-notice/**': { redirect: { to: '/impressum', statusCode: 301 } },
    '/datenschutzerklaerung/**': { redirect: { to: '/datenschutz', statusCode: 301 } },
    '/cookie-richtlinie/**': { redirect: { to: '/datenschutz', statusCode: 301 } },
    '/contact/**': { redirect: { to: '/impressum', statusCode: 301 } },
    '/register/**': { redirect: { to: '/login', statusCode: 301 } },
  },

  compatibilityDate: '2026-12-01',

  nitro: {
    preset: 'node-server',
    /** Hintergrund-Jobs (server/tasks): Zufallsverteilung zum Missionsbeginn (MI-25), Punkteabbau der Sanktionsmatrix (SA-15) */
    experimental: { tasks: true },
    scheduledTasks: { '* * * * *': ['missions:autoassign', 'discord:outbox'], '15 3 * * *': ['sanctions:decay'], '30 3 * * *': ['privacy:retention'] },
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
