import { upcomingMissions } from '../../lib/public-missions'

/** Nächste Einsätze für die öffentliche Landingpage; eine Minute zwischengespeichert */
export default defineCachedEventHandler(async () => {
  try {
    return await upcomingMissions(useDb(), { limit: 6 })
  }
  catch (error) {
    // Die Landingpage soll auch ohne Datenbank erscheinen
    console.error('[public/missions]', error)
    return []
  }
}, { maxAge: 60, name: 'public-missions', swr: false })
