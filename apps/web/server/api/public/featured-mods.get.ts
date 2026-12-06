import { cachedFeaturedMods } from '../../lib/workshop'

/** Auf der Landingpage vorgestellte Mods mit Beschreibung aus dem Steam Workshop (fünf Minuten zwischengespeichert) */
export default defineEventHandler(async () => {
  try {
    return await cachedFeaturedMods(useDb(), useRuntimeConfig().steam.apiBase)
  }
  catch (error) {
    // Die Landingpage soll auch ohne Datenbank erscheinen
    console.error('[public/featured-mods]', error)
    return []
  }
})
