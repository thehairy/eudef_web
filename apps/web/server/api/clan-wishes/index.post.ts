import { CLAN_WISH } from '@eudef/domain'
import { z } from 'zod'
import { createClanWish } from '../../lib/clan-wishes'

const Body = z.object({
  text: z.string().max(CLAN_WISH.textMax + 50),
  topic: z.string().max(24).default(''),
  anonymous: z.boolean().default(false),
})

/** Neuer Wunsch auf der Wunschwand (alle Mitglieder) */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const body = await readValidatedBody(event, Body.parse)
  return runService(() => createClanWish(useDb(), actorOf(auth), body))
})
