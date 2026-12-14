import { normalizeMapPhase } from '@eudef/domain'
import { missionMapRef, planopsPreview } from '../../../lib/tacmap-preview'

/**
 * Vorschaubild der Lagekarte (PLANOPS), vom Portal geholt und ausgeliefert. `phase` = PLANOPS-Phase,
 * `refresh=1` holt neu (nur wer Missionen bearbeiten darf, sonst gilt der Zwischenspeicher).
 */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const q = getQuery(event)
  const phase = normalizeMapPhase(q.phase)
  const refresh = q.refresh === '1' && (auth.permissions.includes('mission.manage') || auth.permissions.includes('mission.create'))
  const img = await runService(async () => planopsPreview(await missionMapRef(useDb(), idParam(event), { member: auth }), phase, { refresh, base: useRuntimeConfig().planops.base }))
  setResponseHeaders(event, {
    'Content-Type': img.mime,
    'Cache-Control': 'private, max-age=300',
    'Content-Security-Policy': 'default-src \'none\'; sandbox',
    'X-Content-Type-Options': 'nosniff',
  })
  return img.data
})
