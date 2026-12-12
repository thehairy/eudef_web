import { z } from 'zod';

const MarketOfferBody = z.object({
  name: z.string().max(128),
  description: z.string().max(4e3),
  price: z.number().int().min(0).max(1e6),
  refundPct: z.number().int().min(0).max(100)
});
const MarketReviewBody = z.object({ approve: z.boolean(), note: z.string().max(512).optional() });
const MarketDisputeBody = z.object({
  action: z.enum(["resolve", "dismiss"]),
  buyer: z.number().int().min(0).max(1e6).optional(),
  comment: z.string().max(2e3)
});

export { MarketReviewBody as M, MarketDisputeBody as a, MarketOfferBody as b };
//# sourceMappingURL=shop-market-body.mjs.map
