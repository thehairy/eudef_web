import { z } from 'zod'
import { addRole, deleteRole, setRoleDisabled, updateRole } from '../../../lib/role-admin'

const Id = z.number().int().positive()
const Body = z.discriminatedUnion('op', [
  z.object({ op: z.literal('add'), name: z.string().max(64), areaId: Id.nullable().optional() }),
  z.object({ op: z.literal('update'), id: Id, areaId: Id.optional(), hint: z.string().max(255).optional(), baseUnlock: z.boolean().optional() }),
  z.object({ op: z.literal('disable'), id: Id, disabled: z.boolean() }),
  z.object({ op: z.literal('delete'), id: Id }),
])

/** 06.2 Rollen ändern */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'slots.templates')
  const body = await readValidatedBody(event, Body.parse)
  const db = useDb()
  const actor = actorOf(auth)
  return (await runService(async () => {
    switch (body.op) {
      case 'add': return addRole(db, actor, body.name, body.areaId)
      case 'update': return updateRole(db, actor, body.id, { areaId: body.areaId, hint: body.hint, baseUnlock: body.baseUnlock })
      case 'disable': return setRoleDisabled(db, actor, body.id, body.disabled)
      case 'delete': return deleteRole(db, actor, body.id)
    }
  })) ?? { ok: true }
})
