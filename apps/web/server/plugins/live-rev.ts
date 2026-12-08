import { liveScopesForWrite } from '@eudef/domain'
import { bumpLive, missionOfImage } from '../lib/live'

/*
 * Live-Aktualisierung: nach jeder erfolgreichen Änderung über die API den Zähler der betroffenen Bereiche hochzählen
 * (Regeln in @eudef/domain live.ts). Offene Seiten sehen das über GET /api/live und laden nach.
 * Bilder (/api/gallery/<bild>) gehören zu einer Mission: die wird vor der Änderung nachgeschlagen, weil das Bild danach
 * gelöscht sein kann. Scheitert das Hochzählen, bleibt es bei einer Warnung; die Änderung selbst ist gültig.
 */
export default defineNitroPlugin((nitroApp) => {
  nitroApp.hooks.hook('request', async (event) => {
    const hit = liveScopesForWrite(event.method, event.path, 200)
    if (!hit?.galleryImageId) return
    try {
      event.context.liveMissionId = await missionOfImage(useDb(), hit.galleryImageId)
    }
    catch {
      // Ohne Mission zählt nur „portal“
    }
  })
  nitroApp.hooks.hook('beforeResponse', async (event) => {
    const hit = liveScopesForWrite(event.method, event.path, event.node.res.statusCode)
    if (!hit) return
    const scopes = [...hit.scopes]
    const missionId = event.context.liveMissionId as number | null | undefined
    if (missionId) scopes.push(`mission:${missionId}`, 'missions')
    try {
      await bumpLive(useDb(), scopes)
    }
    catch (e) {
      console.warn('[live] Stand nicht hochgezählt:', e instanceof Error ? e.message : e)
    }
  })
})
