import { z } from 'zod'
import { saveShopSettings } from '../../../lib/shop'

const Body = z.object({
  minRankId: z.number().int().positive().nullable().optional(),
  requireSteam: z.boolean().optional(),
  cartReminderHours: z.number().int().min(0).max(720).optional(),
  renewNoticeDays: z.number().int().min(0).max(60).optional(),
  removalRefund: z.array(z.object({ days: z.number().int().min(0).max(3650), pct: z.number().int().min(0).max(100) })).max(10).optional(),
  requestRounds: z.number().int().min(1).max(20).optional(),
  requestDeadlineDays: z.number().int().min(1).max(90).optional(),
  requestReminderHours: z.number().int().min(0).max(336).optional(),
  giftCreditsMonthly: z.number().int().min(0).max(1_000_000).optional(),
  giftFeePct: z.number().int().min(0).max(100).optional(),
  giftExpiryDays: z.number().int().min(1).max(90).optional(),
  marketFeePct: z.number().int().min(0).max(100).optional(),
  marketMaxPrice: z.number().int().min(1).max(1_000_000).optional(),
  marketRules: z.string().max(2000).optional(),
  marketMediator: z.enum(['shop.purchases', 'shop.services', 'superuser']).optional(),
})

/** Shop-Einstellungen speichern (nur Superuser) */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  const body = await readValidatedBody(event, Body.parse)
  return runService(() => saveShopSettings(useDb(), actorOf(auth), body))
})
