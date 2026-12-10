import { z } from 'zod'
import { DISCOUNT_LIMITS, PRODUCT_TYPE_KEYS } from '@eudef/domain'

const iso = z.string().datetime({ offset: true }).nullable().transform(v => (v ? new Date(v) : null))
const targets = {
  productIds: z.array(z.number().int().positive()).max(DISCOUNT_LIMITS.targets),
  tagIds: z.array(z.number().int().positive()).max(DISCOUNT_LIMITS.targets),
  types: z.array(z.enum(PRODUCT_TYPE_KEYS)).max(5),
}

export const DiscountBody = z.object({
  kind: z.enum(['event', 'offer']),
  title: z.string().max(DISCOUNT_LIMITS.title),
  mode: z.enum(['pct', 'price']),
  value: z.number().int().min(0).max(DISCOUNT_LIMITS.value),
  startsAt: iso,
  endsAt: iso,
  stock: z.number().int().min(1).max(1_000_000).nullable(),
  active: z.boolean(),
  ...targets,
})

export const CouponBody = z.object({
  code: z.string().max(40),
  title: z.string().max(DISCOUNT_LIMITS.title),
  mode: z.enum(['pct', 'fixed']),
  value: z.number().int().min(0).max(DISCOUNT_LIMITS.value),
  memberIds: z.array(z.number().int().positive()).max(500),
  startsAt: iso,
  endsAt: iso,
  maxTotal: z.number().int().min(1).max(1_000_000).nullable(),
  maxPerMember: z.number().int().min(1).max(1000).nullable(),
  active: z.boolean(),
  ...targets,
})
