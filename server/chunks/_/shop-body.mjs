import { z } from 'zod';
import { aQ as isArsenalName, h5 as PRODUCT_TYPE_KEYS } from '../nitro/nitro.mjs';

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable();
const optInt = z.number().int().min(0).max(1e6).nullable();
const ProductBody = z.object({
  name: z.string().trim().min(1, "Bitte einen Namen angeben.").max(128),
  description: z.string().max(4e3),
  type: z.enum(PRODUCT_TYPE_KEYS),
  tagIds: z.array(z.number().int().positive()).max(20),
  classNames: z.array(z.string().trim().min(1).max(255)).max(30),
  scope: z.enum(["alle", "nur", "ausser"]),
  /** Ob es die Waffenklasse gibt, prüft saveProduct (feste zehn oder Tabelle Waffenklassen) */
  scopeClasses: z.array(z.string().refine(isArsenalName, "Ung\xFCltige Waffenklasse.")).max(20),
  alwaysAllowed: z.boolean(),
  price: z.number().int().min(0).max(1e6),
  minPrice: optInt,
  maxPrice: optInt,
  limitPerMember: z.number().int().min(1).max(1e6).nullable(),
  stock: z.number().int().min(1).max(1e6).nullable(),
  requiresProductId: z.number().int().positive().nullable(),
  requiresMode: z.enum(["own", "bought"]),
  confirm: z.boolean(),
  confirmDays: z.number().int().min(1).max(3650),
  returnable: z.boolean(),
  returnDays: z.number().int().min(1).max(3650),
  refundMode: z.enum(["pct", "fixed"]),
  refundValue: z.number().int().min(0).max(1e6),
  periodDays: z.number().int().min(1).max(3650).nullable(),
  /** WUN-35: weitere Abo-Laufzeiten mit Faktor in Prozent; die Grenzen prüft productError */
  periodOptions: z.array(z.object({ days: z.number().int(), pct: z.number().int() })).max(20).optional(),
  trialDays: z.number().int().min(0).max(3650),
  trialOnce: z.boolean(),
  resumeMode: z.enum(["auto", "click"]),
  availableFrom: day,
  availableTo: day,
  hiddenOutside: z.boolean(),
  /** Anfragen (Paket 4); die Grenzen setzt normalizeRequestTerms */
  terms: z.object({
    rejectionFee: z.number().int().min(0).max(1e6),
    requestFee: z.number().int().min(0).max(1e6),
    planningRefundPct: z.number().int().min(0).max(100),
    maxRounds: z.number().int().min(1).max(20).nullable(),
    deadlineDays: z.number().int().min(1).max(90).nullable(),
    providerId: z.number().int().positive().nullable(),
    prioHigh: z.object({ mode: z.enum(["pct", "fixed"]), value: z.number().int().min(0).max(1e6) }),
    prioLow: z.object({ mode: z.enum(["pct", "fixed"]), value: z.number().int().min(0).max(1e6) }),
    linkItem: z.boolean()
  }).optional()
});
const AmountReason = z.object({
  amount: z.number().int().min(0).max(1e6),
  reason: z.string().trim().min(3, "Bitte einen Grund angeben.").max(512)
});

export { AmountReason as A, ProductBody as P };
//# sourceMappingURL=shop-body.mjs.map
