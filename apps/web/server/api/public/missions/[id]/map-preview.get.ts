import { normalizeMapPhase } from '@eudef/domain'
import { missionMapRef, planopsPreview } from '../../../../lib/tacmap-preview'

/** Vorschaubild der Lagekarte in der Gastansicht, nur wenn der Zeus es dafür freigegeben hat */
export default defineEventHandler(async (event) => {
  const phase = normalizeMapPhase(getQuery(event).phase)
  const img = await runService(async () => planopsPreview(await missionMapRef(useDb(), idParam(event), { guest: true }), phase, { base: useRuntimeConfig().planops.base }))
  setResponseHeaders(event, {
    'Content-Type': img.mime,
    'Cache-Control': 'public, max-age=600',
    'Content-Security-Policy': 'default-src \'none\'; sandbox',
    'X-Content-Type-Options': 'nosniff',
  })
  return img.data
})
