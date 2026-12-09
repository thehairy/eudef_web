import { BINGO_AUTO, BINGO_OBJECTIONS_MAX, BINGO_OBJECTIONS_MIN, type BingoSettings } from '@eudef/domain'
import { z } from 'zod'
import { bingoAdmin, saveBingoSettings } from '../../../lib/bingo'

const Body = z.object({
  enabled: z.boolean(),
  objections: z.number().int().min(BINGO_OBJECTIONS_MIN).max(BINGO_OBJECTIONS_MAX),
  auto: z.object(Object.fromEntries(BINGO_AUTO.map(k => [k, z.boolean()])) as Record<(typeof BINGO_AUTO)[number], z.ZodBoolean>),
})

/** Missions-Bingo an/aus und Regeln (Superuser und Recht bingo.manage) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'bingo.manage')
  const body = await readValidatedBody(event, Body.parse)
  const db = useDb()
  await runService(() => saveBingoSettings(db, actorOf(auth), body as BingoSettings))
  return bingoAdmin(db)
})
