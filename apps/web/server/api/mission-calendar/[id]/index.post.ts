import { PLAN_LIMITS } from '@eudef/domain'
import { z } from 'zod'
import { type PlanAction, planAction } from '../../../lib/mission-calendar'
import { PlanFieldsSchema, PlanSlotSchema } from '../../../lib/mission-calendar-input'

const Note = z.string().max(PLAN_LIMITS.note + 20)
const Body = z.discriminatedUnion('action', [
  z.object({ action: z.literal('edit'), fields: PlanFieldsSchema }),
  z.object({ action: z.literal('approve') }),
  z.object({ action: z.literal('reject'), note: Note }),
  z.object({ action: z.literal('cancel'), note: Note.default('') }),
  PlanSlotSchema.extend({ action: z.literal('move') }),
  PlanSlotSchema.extend({ action: z.literal('retry') }),
  z.object({ action: z.literal('swap'), withId: z.number().int().positive() }),
  z.object({ action: z.literal('approveChange') }),
  z.object({ action: z.literal('rejectChange'), note: Note }),
  z.object({ action: z.literal('withdrawChange') }),
])

/** Aktionen an einem Kalendereintrag: bearbeiten, genehmigen/ablehnen, absagen, verschieben, tauschen, Änderungsanträge */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const body = await readValidatedBody(event, Body.parse)
  return runService(() => planAction(useDb(), viewerOf(auth), idParam(event), body as PlanAction))
})
