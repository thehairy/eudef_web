import { z } from 'zod';
import { fp as DISCOUNT_LIMITS, fq as PRODUCT_TYPE_KEYS } from '../nitro/nitro.mjs';

const iso = z.string().datetime({ offset: true }).nullable().transform((v) => v ? new Date(v) : null);
const targets = {
  productIds: z.array(z.number().int().positive()).max(DISCOUNT_LIMITS.targets),
  tagIds: z.array(z.number().int().positive()).max(DISCOUNT_LIMITS.targets),
  types: z.array(z.enum(PRODUCT_TYPE_KEYS)).max(5)
};
const DiscountBody = z.object({
  kind: z.enum(["event", "offer"]),
  title: z.string().max(DISCOUNT_LIMITS.title),
  mode: z.enum(["pct", "price"]),
  value: z.number().int().min(0).max(DISCOUNT_LIMITS.value),
  startsAt: iso,
  endsAt: iso,
  stock: z.number().int().min(1).max(1e6).nullable(),
  active: z.boolean(),
  ...targets
});
const CouponBody = z.object({
  code: z.string().max(40),
  title: z.string().max(DISCOUNT_LIMITS.title),
  mode: z.enum(["pct", "fixed"]),
  value: z.number().int().min(0).max(DISCOUNT_LIMITS.value),
  memberIds: z.array(z.number().int().positive()).max(500),
  startsAt: iso,
  endsAt: iso,
  maxTotal: z.number().int().min(1).max(1e6).nullable(),
  maxPerMember: z.number().int().min(1).max(1e3).nullable(),
  active: z.boolean(),
  ...targets
});

export { CouponBody as C, DiscountBody as D };
//# sourceMappingURL=shop-discount-body.mjs.map
