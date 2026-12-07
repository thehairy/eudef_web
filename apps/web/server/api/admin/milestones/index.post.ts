import { z } from 'zod'
import { addMilestone, deleteMilestone, moveMilestone, updateMilestone } from '../../../lib/milestones'
import { setMilestoneLms } from '../../../lib/skilltree-milestones'

const Id = z.number().int().positive()
const Body = z.discriminatedUnion('op', [
  z.object({ op: z.literal('add'), areaId: Id, name: z.string().max(200), description: z.string().max(2000).optional() }),
  z.object({ op: z.literal('update'), id: Id, name: z.string().max(200).optional(), description: z.string().max(2000).optional() }),
  z.object({ op: z.literal('move'), id: Id, dir: z.union([z.literal(-1), z.literal(1)]) }),
  z.object({ op: z.literal('delete'), id: Id, confirm: z.boolean().optional() }),
  // Skilltree: abgeschlossen durch Abzeichen/Skill im LMS; lms null = Zuordnung lösen
  z.object({ op: z.literal('lms'), id: Id, lms: z.object({ projectId: z.string().min(1).max(128), kind: z.enum(['badge', 'skill']), ref: z.string().min(1).max(128), name: z.string().max(256) }).nullable() }),
])

/** 06.2 Ausbildungscenter: Meilensteine anlegen, ändern, sortieren, löschen */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'slots.templates')
  const body = await readValidatedBody(event, Body.parse)
  const db = useDb()
  const actor = actorOf(auth)
  return (await runService(async () => {
    switch (body.op) {
      case 'add': return addMilestone(db, actor, body.areaId, body.name, body.description)
      case 'update': return updateMilestone(db, actor, body.id, { name: body.name, description: body.description })
      case 'move': return moveMilestone(db, actor, body.id, body.dir)
      case 'delete': return deleteMilestone(db, actor, body.id, body.confirm)
      case 'lms': return setMilestoneLms(db, useSkilltreeEnv(), actor, body.id, body.lms)
    }
  })) ?? { ok: true }
})
