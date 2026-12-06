import { z } from 'zod'
import type { StoredGroup } from '@eudef/db'
import { createMission } from '../../lib/mission-create'

const Body = DetailsSchema.extend({
  missionId: z.number().int().positive().nullable().optional(),
  teamSetId: z.number().int().positive().nullable(),
  groups: GroupsSchema,
  limitsOverridden: z.boolean(),
  useFixedHolders: z.boolean().default(false),
  briefing: z.record(z.string(), z.unknown()).optional(),
})

/** Neue Mission (ME-01 ff.) oder abgelehnte erneut einreichen */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'mission.create')
  const body = await readValidatedBody(event, Body.parse)
  return runService(() => createMission(useDb(), viewerOf(auth), { ...body, groups: body.groups as StoredGroup[] }))
})
