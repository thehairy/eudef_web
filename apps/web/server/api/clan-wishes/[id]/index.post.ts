import { CLAN_WISH, CLAN_WISH_MANUAL_STATUSES } from '@eudef/domain'
import { z } from 'zod'
import { type ClanWishAction, clanWishAction } from '../../../lib/clan-wishes'

const Body = z.discriminatedUnion('action', [
  z.object({ action: z.literal('vote'), on: z.boolean() }),
  z.object({ action: z.literal('comment'), text: z.string().max(CLAN_WISH.commentMax + 50) }),
  z.object({ action: z.literal('deleteComment'), commentId: z.number().int().positive() }),
  z.object({ action: z.literal('edit'), text: z.string().max(CLAN_WISH.textMax + 50), topic: z.string().max(24).optional(), anonymous: z.boolean().optional() }),
  z.object({ action: z.literal('delete') }),
  z.object({ action: z.literal('manage'), status: z.enum(CLAN_WISH_MANUAL_STATUSES), answer: z.string().max(CLAN_WISH.answerMax + 50) }),
  z.object({ action: z.literal('hide'), reason: z.string().max(CLAN_WISH.reasonMax) }),
  z.object({ action: z.literal('unhide') }),
  z.object({ action: z.literal('merge'), intoId: z.number().int().positive() }),
  z.object({ action: z.literal('ticket'), note: z.string().max(1000).optional() }),
])

/** Aktionen an einem Wunsch: +1, Kommentar, eigene bearbeiten/löschen; Verwalten (Recht wishes.clan) */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const body = await readValidatedBody(event, Body.parse)
  return runService(() => clanWishAction(useDb(), viewerOf(auth), idParam(event), body as ClanWishAction))
})
