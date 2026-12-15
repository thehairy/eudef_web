import { z } from 'zod'
import { CREDIT_EVENT_TYPES, CREDIT_LIMITS, CREDIT_SWITCHES, RANK_BONUS_BASES } from '@eudef/domain'
import { saveCreditsSettings } from '../../../lib/credits'

const amount = z.number().int().min(0).max(100_000)
const perType = <T extends z.ZodTypeAny>(t: T) => z.object(Object.fromEntries(CREDIT_EVENT_TYPES.map(k => [k, t])) as Record<(typeof CREDIT_EVENT_TYPES)[number], T>)
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)

const Config = z.object({
  sources: z.object(Object.fromEntries(CREDIT_SWITCHES.map(k => [k, z.boolean()])) as Record<(typeof CREDIT_SWITCHES)[number], z.ZodBoolean>),
  types: perType(z.boolean()),
  rates: perType(z.number().int().min(0).max(1000)),
  roleBonus: z.array(z.object({
    kind: z.enum(['role', 'builder', 'zeus']),
    roleId: z.number().int().positive().nullable(),
    mode: z.enum(['pct', 'fixed']),
    value: z.number().int().min(0).max(100_000),
  })).max(50),
  streak: perType(z.object({ n: z.number().int().min(0).max(100), amount })),
  promotion: z.object({
    default: amount,
    ranks: z.record(z.string().regex(/^\d+$/), amount),
    bonus: z.object({
      steps: z.array(z.object({ rankIds: z.array(z.number().int().positive()).min(1, 'Jede Stufe des Rang-Zuschlags braucht mindestens einen Rang.').max(200), pct: z.number().int().min(0).max(1000) })).max(50),
      stack: z.enum(['max', 'sum']),
      applies: z.object(Object.fromEntries(RANK_BONUS_BASES.map(k => [k, z.boolean()])) as Record<(typeof RANK_BONUS_BASES)[number], z.ZodBoolean>),
    }),
  }),
  amounts: z.object({ aar: amount, feedback: amount, review: amount }),
  events: z.array(z.object({
    id: z.string().min(1).max(32),
    title: z.string().trim().min(1, 'Jedes globale Event braucht einen Titel.').max(80),
    from: day,
    to: day,
    factor: z.number().int().min(101, 'Der Faktor muss über 100 % liegen.').max(1000),
    types: z.array(z.enum(CREDIT_EVENT_TYPES)).max(4),
  })).max(100),
  slotFee: perType(amount),
})

const Body = z.object({
  enabled: z.boolean().optional(),
  currency: z.string().trim().min(1).max(24).optional(),
  minRankId: z.number().int().positive().nullable().optional(),
  slotHoldDays: z.number().int().min(1).max(CREDIT_LIMITS.slotHoldDays).optional(),
  config: Config.optional(),
})

/** Credits: Hauptschalter, Währungsname, Konto ab Rang und Regeln (nur Superuser); geänderte Regeln = neuer Stand */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  const body = await readValidatedBody(event, Body.parse)
  return runService(() => saveCreditsSettings(useDb(), actorOf(auth), body))
})
