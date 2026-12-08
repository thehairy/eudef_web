/**
 * SEO-Grundlage für jede Seite (in app.vue): kanonische Adresse, Open-Graph- und Twitter-Karten mit Vorschaubild.
 * Seiten setzen Titel, Beschreibung und bei Bedarf ein eigenes Bild selbst (useSeoMeta), das hier ist nur der Standard.
 * Domain aus NUXT_PUBLIC_SITE_URL, sonst die der Anfrage (wie robots.txt und sitemap.xml).
 */
export const SITE_NAME = 'EUDEF · European Defence Force'
export const OG_IMAGE_PATH = '/img/og/eudef-og.jpg'

export function useSiteOrigin(): string {
  const configured = String(useRuntimeConfig().public.siteUrl ?? '').trim()
  if (configured) {
    try {
      return new URL(configured).origin
    }
    catch {
      /* ungültige Angabe: Adresse der Anfrage */
    }
  }
  return useRequestURL().origin
}

export function useSiteSeo() {
  const route = useRoute()
  const origin = useSiteOrigin()
  // Ohne Abfrage und Schrägstrich am Ende, damit /einsatz/2?x und /einsatz/2/ als eine Seite zählen
  const canonical = computed(() => origin + (route.path === '/' ? '/' : route.path.replace(/\/+$/, '')))

  useHead({ link: [{ rel: 'canonical', href: canonical }] })
  useSeoMeta({
    ogSiteName: SITE_NAME,
    ogLocale: 'de_DE',
    ogUrl: canonical,
    ogImage: origin + OG_IMAGE_PATH,
    ogImageWidth: 1200,
    ogImageHeight: 630,
    ogImageAlt: 'EUDEF – European Defence Force, deutscher Arma 3 MilSim-Clan',
    twitterCard: 'summary_large_image',
  })
}
