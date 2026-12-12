import { z } from 'zod';
import { c3 as CREDIT_EVENT_TYPES, c4 as CREDIT_RULE_KINDS } from '../nitro/nitro.mjs';

const RuleBody = z.object({
  name: z.string().trim().min(1, "Bitte einen Namen angeben.").max(128),
  amount: z.number().int().min(1).max(1e5),
  repeat: z.boolean(),
  active: z.boolean(),
  conditions: z.array(z.object({
    kind: z.enum(CREDIT_RULE_KINDS.map((k) => k.key)),
    value: z.number().min(0).max(1e5),
    areaId: z.number().int().positive().optional(),
    type: z.enum(CREDIT_EVENT_TYPES).optional(),
    milestoneId: z.number().int().positive().optional()
  })).min(1, "Mindestens eine Bedingung angeben.").max(8)
});

export { RuleBody as R };
//# sourceMappingURL=credit-rule-body.mjs.map
