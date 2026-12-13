import { CLAN_WISH, CLAN_WISH_LIMITS } from '@eudef/domain'
import { z } from 'zod'
import { saveClanWishSettings } from '../../../lib/clan-wishes'

const Body = z.object({
  comments: z.boolean(),
  anonymous: z.boolean(),
  perDay: z.number().int().min(CLAN_WISH_LIMITS.perDay[0]).max(CLAN_WISH_LIMITS.perDay[1]),
  topics: z.array(z.object({ id: z.string().max(24).default(''), name: z.string().trim().min(1).max(CLAN_WISH.topicMax) })).max(CLAN_WISH.topicsMax),
})

/** Einstellungen der Wunschwand speichern (Recht wishes.clan) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'wishes.clan')
  const body = await readValidatedBody(event, Body.parse)
  return { settings: await saveClanWishSettings(useDb(), actorOf(auth), body) }
})
