import { z } from 'zod';
import { de as DONATION_LIMITS, df as DONATION_PERIODS } from '../nitro/nitro.mjs';

const DonationBody = z.object({
  memberId: z.number().int().positive().nullable(),
  amount: z.number().int().min(1).max(DONATION_LIMITS.amount),
  fee: z.number().int().min(0).max(DONATION_LIMITS.amount),
  receivedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  method: z.enum(["paypal", "transfer", "other"]),
  reference: z.string().max(DONATION_LIMITS.reference).default(""),
  named: z.boolean().default(false),
  note: z.string().max(DONATION_LIMITS.note).default("")
});
const DonationSettingsBody = z.object({
  enabled: z.boolean().optional(),
  recipient: z.string().max(DONATION_LIMITS.recipient).optional(),
  hint: z.string().max(DONATION_LIMITS.hint).optional(),
  buttons: z.array(z.object({ label: z.string().max(DONATION_LIMITS.label), url: z.string().max(DONATION_LIMITS.url) })).max(DONATION_LIMITS.buttons).optional(),
  places: z.object({ dashboard: z.boolean(), shop: z.boolean(), landing: z.boolean() }).optional(),
  goal: z.object({
    period: z.enum(DONATION_PERIODS),
    amount: z.number().int().min(0).max(DONATION_LIMITS.amount),
    overrides: z.record(z.string().max(8), z.number().int().min(0).max(DONATION_LIMITS.amount))
  }).optional(),
  minAmount: z.number().int().min(0).max(DONATION_LIMITS.amount).optional(),
  fee: z.object({ pct: z.number().min(0).max(50), fixed: z.number().int().min(0).max(1e4) }).optional(),
  bonus: z.object({ enabled: z.boolean(), factor: z.number().int().min(100).max(1e3), types: z.array(z.enum(["main_event", "off_duty", "drill", "training"])) }).optional(),
  publicSum: z.boolean().optional(),
  showNames: z.boolean().optional()
});

export { DonationBody as D, DonationSettingsBody as a };
//# sourceMappingURL=donation-body.mjs.map
