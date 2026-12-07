import { GALLERY_LIMITS, GALLERY_PUBLIC_MODES } from '@eudef/domain'
import { z } from 'zod'
import { saveGallerySettings } from '../../../lib/gallery'

const n = ([lo, hi]: readonly [number, number]) => z.number().int().min(lo).max(hi)
const Body = z.object({
  uploadDays: n(GALLERY_LIMITS.uploadDays),
  maxPerMission: n(GALLERY_LIMITS.maxPerMission),
  maxInputMb: n(GALLERY_LIMITS.maxInputMb),
  hideAt: n(GALLERY_LIMITS.hideAt),
  trashDays: n(GALLERY_LIMITS.trashDays),
  voting: z.boolean(),
  publicWeekly: z.enum(GALLERY_PUBLIC_MODES),
})

/** Einstellungen der Galerie (nur Superuser; Moderatoren sehen sie) */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  const body = await readValidatedBody(event, Body.parse)
  return runService(() => saveGallerySettings(useDb(), actorOf(auth), body))
})
