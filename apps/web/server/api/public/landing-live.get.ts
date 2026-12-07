import { landingLive } from '../../lib/landing-live'

/** Live-Bausteine der Landingpage: Stärke der Einheiten und TeamSpeak-Zähler, nur Anzahlen; eine Minute zwischengespeichert */
export default defineCachedEventHandler(async () => {
  try {
    return await landingLive(useDb(), useTsEnv())
  }
  catch (error) {
    console.error('[public/landing-live]', error)
    return { org: [], online: null, weekly: null }
  }
}, { maxAge: 60, name: 'public-landing-live', swr: false })
