import { z } from 'zod'
import { PRODUCT_TYPE_KEYS, WEAPON_POOLS } from '@eudef/domain'

/** Formular eines Produkts; die Prüfung im Detail macht productError (@eudef/domain shop.ts) */
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable()
const optInt = z.number().int().min(0).max(1_000_000).nullable()

export const ProductBody = z.object({
  name: z.string().trim().min(1, 'Bitte einen Namen angeben.').max(128),
  description: z.string().max(4000),
  type: z.enum(PRODUCT_TYPE_KEYS),
  tagIds: z.array(z.number().int().positive()).max(20),
  classNames: z.array(z.string().trim().min(1).max(255)).max(30),
  scope: z.enum(['alle', 'nur', 'ausser']),
  scopeClasses: z.array(z.string().refine(v => WEAPON_POOLS.includes(v), 'Unbekannte Waffenklasse.')).max(20),
  alwaysAllowed: z.boolean(),
  price: z.number().int().min(0).max(1_000_000),
  minPrice: optInt,
  maxPrice: optInt,
  limitPerMember: z.number().int().min(1).max(1_000_000).nullable(),
  stock: z.number().int().min(1).max(1_000_000).nullable(),
  requiresProductId: z.number().int().positive().nullable(),
  requiresMode: z.enum(['own', 'bought']),
  confirm: z.boolean(),
  confirmDays: z.number().int().min(1).max(3650),
  returnable: z.boolean(),
  returnDays: z.number().int().min(1).max(3650),
  refundMode: z.enum(['pct', 'fixed']),
  refundValue: z.number().int().min(0).max(1_000_000),
  periodDays: z.number().int().min(1).max(3650).nullable(),
  trialDays: z.number().int().min(0).max(3650),
  trialOnce: z.boolean(),
  resumeMode: z.enum(['auto', 'click']),
  availableFrom: day,
  availableTo: day,
  hiddenOutside: z.boolean(),
})

export const AmountReason = z.object({
  amount: z.number().int().min(0).max(1_000_000),
  reason: z.string().trim().min(3, 'Bitte einen Grund angeben.').max(512),
})
