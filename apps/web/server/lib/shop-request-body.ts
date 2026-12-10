import { z } from 'zod'
import { REQUEST_ACTIONS, WEAPON_POOLS } from '@eudef/domain'
import type { MemberAuth } from '../utils/auth'
import type { RequestActor } from './shop-requests.ts'

/** Wer handelt: mit Rechten und Superuser-Kennzeichen (Anfragen prüfen die Art selbst) */
export const requestActorOf = (auth: MemberAuth): RequestActor => ({ id: auth.memberId, callsign: auth.card.callsign, isSuperuser: auth.card.isSuperuser, permissions: auth.permissions })

export const NewRequestBody = z.object({
  productId: z.number().int().positive(),
  title: z.string().max(128),
  description: z.string().max(4000),
  className: z.string().max(255).optional(),
  priority: z.enum(['normal', 'high', 'low']).optional(),
  giftToId: z.number().int().positive().nullable().optional(),
  giftMessage: z.string().max(500).optional(),
})

export const RequestActionBody = z.object({
  action: z.enum(REQUEST_ACTIONS),
  comment: z.string().max(2000).optional(),
  price: z.number().int().min(0).max(1_000_000).optional(),
  estimate: z.string().max(128).optional(),
  scope: z.enum(['alle', 'nur', 'ausser']).optional(),
  scopeClasses: z.array(z.string().refine(v => WEAPON_POOLS.includes(v), 'Unbekannte Waffenklasse.')).max(20).optional(),
  className: z.string().max(255).optional(),
  chargeFee: z.boolean().optional(),
  url: z.string().max(512).optional(),
  classNames: z.array(z.string().max(255)).max(30).optional(),
  steps: z.array(z.object({
    title: z.string().max(128),
    dueOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
    status: z.enum(['open', 'doing', 'done']),
  })).max(30).optional(),
})
