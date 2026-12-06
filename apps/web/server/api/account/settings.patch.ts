import { z } from 'zod'
import { ACCENTS, saveSettings, SLOT_VIEWS } from '../../lib/accounts'

const Body = z.object({
  notifyMissions: z.boolean(),
  notifySlot: z.boolean(),
  notifyFeedback: z.boolean(),
  notifyPromotion: z.boolean(),
  accent: z.enum(ACCENTS),
  slotView: z.enum(SLOT_VIEWS),
  slotHelpHidden: z.boolean(),
}).partial().strict()

/** Benachrichtigungen per Discord-DM (ZK-18) und Darstellung (ZK-19, ZK-20) */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event, ['member', 'discharged'])
  const patch = await readValidatedBody(event, Body.parse)
  return saveSettings(useDb(), auth.memberId, patch)
})
