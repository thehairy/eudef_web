import { z } from 'zod'
import { addTsMapping } from '../../../../lib/teamspeak/admin'

const Body = z.object({
  source: z.enum(['rank', 'career', 'post', 'orgUnit', 'member']),
  sourceId: z.number().int().positive().nullable(),
  groupIds: z.array(z.string().trim().max(10)).min(1).max(50),
})

/** 06.7: Eine oder mehrere Servergruppen einer Quelle zuordnen (Rang, Laufbahn, Dienstposten, OE, alle Mitglieder) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'teamspeak.manage')
  const body = await readValidatedBody(event, Body.parse)
  return runService(() => addTsMapping(useDb(), { id: auth.memberId }, body))
})
