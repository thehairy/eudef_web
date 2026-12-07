import { YEAR_REVIEW_CHAPTERS, YEAR_REVIEW_DESIGNS, type YearReviewSettings } from '@eudef/domain'
import { z } from 'zod'
import { saveYearReviewSettings, yearReviewReach } from '../../../lib/year-review'

const Day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)

const Body = z.object({
  enabled: z.boolean(),
  year: z.number().int().min(2000).max(2100),
  showFrom: Day,
  showUntil: Day,
  designs: z.array(z.enum(YEAR_REVIEW_DESIGNS)).min(1).max(2),
  defaultDesign: z.enum(YEAR_REVIEW_DESIGNS),
  chapters: z.object(Object.fromEntries(YEAR_REVIEW_CHAPTERS.map(k => [k, z.boolean()])) as Record<(typeof YEAR_REVIEW_CHAPTERS)[number], z.ZodBoolean>),
  minOperations: z.number().int().min(0).max(50),
})

/** Jahresrückblick einstellen – nur Superuser */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  const body = await readValidatedBody(event, Body.parse)
  const db = useDb()
  const settings = await runService(() => saveYearReviewSettings(db, { id: auth.memberId, callsign: auth.card.callsign }, body as YearReviewSettings))
  return { settings, reach: await yearReviewReach(db, settings.year, settings.minOperations) }
})
