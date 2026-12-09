import { z } from 'zod'
import { CREDIT_EVENT_TYPES, CREDIT_RULE_KINDS } from '@eudef/domain'

/** Formular einer Meilenstein-Regel; die Prüfung im Detail macht creditRuleError (@eudef/domain) */
export const RuleBody = z.object({
  name: z.string().trim().min(1, 'Bitte einen Namen angeben.').max(128),
  amount: z.number().int().min(1).max(100_000),
  repeat: z.boolean(),
  active: z.boolean(),
  conditions: z.array(z.object({
    kind: z.enum(CREDIT_RULE_KINDS.map(k => k.key) as [string, ...string[]]),
    value: z.number().min(0).max(100_000),
    areaId: z.number().int().positive().optional(),
    type: z.enum(CREDIT_EVENT_TYPES).optional(),
    milestoneId: z.number().int().positive().optional(),
  })).min(1, 'Mindestens eine Bedingung angeben.').max(8),
})
