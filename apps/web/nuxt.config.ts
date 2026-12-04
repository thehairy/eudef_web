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
  },

  /** SSR nur für die öffentliche Seite; das Portal hinter dem Login rendert im Browser. */
  routeRules: {
    '/portal/**': { ssr: false },
  },

  compatibilityDate: '2026-12-01',

  nitro: {
    preset: 'node-server',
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
