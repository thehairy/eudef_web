import { ROTATION_ACTIONS, ROTATION_RULES_MAX, ROTATION_SCOPES, ROTATION_STEPS, ROTATION_STREAK_MAX, ROTATION_WAIT_MAX, ROTATION_WINDOW_MAX } from '@eudef/domain'
import { z } from 'zod'
import { saveRotationSettings } from '../../../lib/slot-rotation'

const Ids = z.array(z.number().int().positive()).max(500)
const Rule = z.object({
  id: z.string().min(1).max(32),
  name: z.string().max(64),
  enabled: z.boolean(),
  scope: z.enum(ROTATION_SCOPES),
  streak: z.number().int().min(2).max(ROTATION_STREAK_MAX),
  skipStep: z.enum(ROTATION_STEPS),
  otherStep: z.enum(['reset', 'minus']),
  windowMissions: z.number().int().min(0).max(ROTATION_WINDOW_MAX),
  eventTypes: z.array(z.enum(['main_event', 'off_duty', 'drill', 'training'])).max(4),
  action: z.enum(ROTATION_ACTIONS),
  waitHours: z.number().int().min(1).max(ROTATION_WAIT_MAX),
  roleIds: Ids,
  areaIds: Ids,
  exceptRoleIds: Ids,
  exceptLeadRoles: z.boolean(),
  exceptLeadSlots: z.boolean(),
  exceptZeus: z.boolean(),
  exceptFixed: z.boolean(),
  countZeusAssigned: z.boolean(),
})
const Body = z.object({ enabled: z.boolean(), rules: z.array(Rule).max(ROTATION_RULES_MAX) })

/** Slot-Rotation speichern (mit „Alle Missionen verwalten“) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'mission.manage')
  const body = await readValidatedBody(event, Body.parse)
  return { settings: await runService(() => saveRotationSettings(useDb(), actorOf(auth), body)) }
})
