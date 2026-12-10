// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  modules: ['@nuxt/ui'],

  devtools: { enabled: true },

  app: {
    head: {
      htmlAttrs: { lang: 'de' },
      title: 'EUDEF · European Defence Force',
      link: [
        { rel: 'icon', type: 'image/png', href: '/favicon.png' },
        /* Portal als App (PWA): Manifest, Symbol für den Home-Bildschirm (iOS), Service Worker in plugins/pwa.client.ts */
        { rel: 'manifest', href: '/manifest.webmanifest' },
        { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' },
      ],
      meta: [
        { name: 'theme-color', content: '#0b0d10' },
        { name: 'mobile-web-app-capable', content: 'yes' },
        { name: 'apple-mobile-web-app-capable', content: 'yes' },
        { name: 'apple-mobile-web-app-title', content: 'EUDEF' },
        /* Statusleiste schwarz statt durchscheinend: Das Layout muss so keine Notch-Abstände (safe-area) kennen */
        { name: 'apple-mobile-web-app-status-bar-style', content: 'black' },
      ],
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
    /**
     * NUXT_DATABASE_RO_URL: eigener DB-Benutzer, der nur lesen darf (Plesk-Rolle „Nur lesen“), für Entwicklerportal ›
     * 06 Datenbank (Datagrid, SQL-Konsole). Leer = das Werkzeug liest über NUXT_DATABASE_URL in einer Transaktion READ ONLY.
     */
    databaseRoUrl: '',
    /** NUXT_CRON_SECRET: Schlüssel für den Cron-Takt /api/cron/tick (Webhosting). Leer = Endpunkt aus. */
    cronSecret: '',
    /**
     * NUXT_SECRET_KEY: mindestens 32 Zeichen, z. B. `openssl rand -base64 48`. Verschlüsselt Geheimnisse, die im Adminpanel
     * eingegeben werden (Bot-Token, Client-Secret, TeamSpeak-Passwort), siehe server/lib/secret-box.ts. Nie in die Datenbank.
     */
    secretKey: '',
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
    /**
     * Entwicklerportal › 03 GitHub (NUXT_GITHUB_*): Portal-Repo, PRs in `branch`; was `liveBranch` noch fehlt, ist „noch nicht live“.
     * Token optional (öffentliches Repo), hebt das Abfragelimit von 60 auf 5000 je Stunde.
     */
    /**
     * Steam Web API für die Workshop-Beschreibungen vorgestellter Mods (NUXT_STEAM_API_BASE nur für Tests);
     * Steam-Anmeldung (OpenID) für „Mit Steam verknüpfen“ im Konto (NUXT_STEAM_OPENID_URL nur für Tests)
     */
    steam: {
      apiBase: 'https://api.steampowered.com',
      openidUrl: 'https://steamcommunity.com/openid/login',
    },
    /** Lagekarte: Adresse, von der der Server Vorschaubilder holt (NUXT_PLANOPS_BASE nur für Tests) */
    planops: {
      base: 'https://maps.plan-ops.fr',
    },
    github: {
      repo: 'thehairy/eudef_web',
      token: '',
      branch: 'main',
      liveBranch: 'netcup',
      apiBase: 'https://api.github.com',
    },
    /**
     * Entwicklerportal › 02 Deploy (NUXT_DEPLOY_*): Zweig mit dem fertigen Paket, den Plesk holt, und der Workflow, der es
     * baut. `token` braucht „Pull requests: Read and write“ (Deploy-PR anlegen) und „Contents: Read and write“ (mergen);
     * leer = NUXT_GITHUB_TOKEN. `pleskUrl` = Link für „Plesk öffnen“, wenn Plesk den neuen Stand nicht geholt hat.
     */
    deploy: {
      packageBranch: 'deploy-netcup',
      workflow: 'deploy-netcup.yml',
      token: '',
      pleskUrl: '',
    },
    /**
     * TeamSpeak-ServerQuery (NUXT_TEAMSPEAK_*). Nur Vorbelegung: Im Adminpanel 06.7 gespeicherte Werte gehen vor,
     * und eingeschaltet wird die Anbindung nur dort (Superuser).
     */
    teamspeak: {
      /** Adresse des TS-Servers ohne Port, z. B. ts42.nitrado.net */
      host: '',
      /** Raw-ServerQuery-Port, meist 10011 */
      queryPort: 10011,
      /** Sprachport des virtuellen Servers (wie in der TS-Adresse hinter dem Doppelpunkt) */
      serverPort: 0,
      queryUser: '',
      queryPassword: '',
      /** Name des Portals in der TS-Clientliste */
      nickname: 'EUDEF-Portal',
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
      /** NUXT_PUBLIC_SKILLTREE_URL: Skilltree (LMS), Knopf „Skilltree öffnen“ unter 05.2 (Rückfall, wenn im Adminpanel keine Adresse steht) */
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
        /**
         * NUXT_PUBLIC_LEGAL_SERVER_LOG_DAYS: Aufbewahrung der Zugriffsprotokolle mit IP. Root-Server: ops/Caddyfile (7 Tage).
         * Webhosting: so, wie die Log-Rotation in Plesk/WCP eingestellt ist (docs/betrieb-netcup.md).
         */
        serverLogDays: '7',
      },
    },
  },

  /** SSR nur für die öffentliche Seite; das Portal hinter dem Login rendert im Browser. */
  routeRules: {
    /* Service Worker immer frisch prüfen, sonst kommen Änderungen erst nach bis zu 24 Stunden an */
    '/sw.js': { headers: { 'cache-control': 'no-cache' } },
    /* Hinter dem Login: nie in die Suche (SEO), robots.txt lässt sie dafür absichtlich zu */
    '/portal': { ssr: false, headers: { 'x-robots-tag': 'noindex, nofollow' } },
    '/portal/**': { ssr: false, headers: { 'x-robots-tag': 'noindex, nofollow' } },
    '/login': { ssr: false, headers: { 'x-robots-tag': 'noindex, nofollow' } },
    '/entwickler': { headers: { 'x-robots-tag': 'noindex, nofollow' } },
    '/entwickler/**': { headers: { 'x-robots-tag': 'noindex, nofollow' } },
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
    /**
     * Hintergrund-Jobs: ein Takt jede Minute (server/tasks/jobs/tick.ts), die Jobs und ihre Zeiten stehen in server/lib/jobs.ts.
     * Auf dem Webhosting gibt zusätzlich ein Cronjob den Takt über /api/cron/tick (docs/betrieb-netcup.md).
     */
    experimental: { tasks: true },
    scheduledTasks: { '* * * * *': ['jobs:tick'] },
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
