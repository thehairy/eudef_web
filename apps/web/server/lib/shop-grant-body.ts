import { z } from 'zod'
import { GRANT_LIMITS, isArsenalName } from '@eudef/domain'

/** WUN-65: Item vergeben; die Prüfung im Detail macht grantError (@eudef/domain shop-grants.ts) */
export const GrantBody = z.object({
  memberIds: z.array(z.number().int().positive()).min(1).max(GRANT_LIMITS.members),
  reason: z.string().max(GRANT_LIMITS.reason),
  item: z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('product'), productId: z.number().int().positive(), periodDays: z.number().int().min(1).max(3650).nullable().optional() }),
    z.object({
      kind: z.literal('custom'),
      name: z.string().max(128),
      classNames: z.array(z.string().trim().max(255)).max(30),
      scope: z.enum(['alle', 'nur', 'ausser']),
      scopeClasses: z.array(z.string().refine(isArsenalName, 'Ungültige Waffenklasse.')).max(20),
      alwaysAllowed: z.boolean(),
      days: z.number().int().min(1).max(3650).nullable(),
    }),
  ]),
})
