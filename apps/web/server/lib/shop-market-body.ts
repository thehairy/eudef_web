import { z } from 'zod'

export const MarketOfferBody = z.object({
  name: z.string().max(128),
  description: z.string().max(4000),
  price: z.number().int().min(0).max(1_000_000),
  refundPct: z.number().int().min(0).max(100),
})

export const MarketReviewBody = z.object({ approve: z.boolean(), note: z.string().max(512).optional() })

export const MarketDisputeBody = z.object({
  action: z.enum(['resolve', 'dismiss']),
  buyer: z.number().int().min(0).max(1_000_000).optional(),
  comment: z.string().max(2000),
})
