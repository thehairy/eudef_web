import { z } from 'zod'
import { canManageMission, loadMissionState } from '../../../lib/mission-data'
import { leadGroupsOf, saveMissionRadio } from '../../../lib/radio'

const Setting = RadioSettingSchema.nullable()
const Body = z.object({
  nets: ListRadioSchema.shape.nets.optional(),
  teams: z.record(z.string().max(32), z.object({
    sr: Setting.optional(),
    lr: z.string().max(32).nullable().optional(),
    reportsTo: z.string().max(32).optional(),
    squads: z.record(z.string().max(8), Setting).optional(),
  })).optional(),
})

/** Funkplan einer Mission ändern: Zeus/Missionsbauer alle Netze, Teamführer die Shortrange-Netze ihres Teams */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const body = await readValidatedBody(event, Body.parse)
  const db = useDb()
  const id = idParam(event)
  const v = viewerOf(auth)
  await runService(async () => {
    const st = await loadMissionState(db, id)
    if (!st) throw createError({ statusCode: 404, statusMessage: 'Mission nicht gefunden.' })
    if (st.m.status === 'cancelled') throw createError({ statusCode: 409, statusMessage: 'Die Mission ist abgesagt.' })
    const scope = canManageMission(st, { memberId: v.id, permissions: v.permissions }) ? 'all' as const : leadGroupsOf(st.groups, st.assignment, v.id)
    if (scope !== 'all' && !scope.length) throw createError({ statusCode: 403, statusMessage: 'Den Funkplan ändern Zeus, Missionsbauer und Teamführer (für ihr Team).' })
    await saveMissionRadio(db, actorOf(auth), id, body, scope)
  })
  return { ok: true }
})
