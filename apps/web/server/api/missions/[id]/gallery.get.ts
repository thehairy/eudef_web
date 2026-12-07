import { missionGallery } from '../../../lib/gallery'

/** Reiter „04 Bilder“: Bilder der Mission, Zeitfenster, eigene Stimme und Kontingent */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  setHeader(event, 'cache-control', 'no-store')
  return runService(() => missionGallery(useDb(), viewerOf(auth), idParam(event)))
})
