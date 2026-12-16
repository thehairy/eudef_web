import { LEAD_LEVELS } from '@eudef/domain'
import { z } from 'zod'
import { applyTrainingGrants } from '../../../lib/training'
import { addRole, capRoleUnlocks, deleteRole, lockRoleForAll, renameRole, saveRules, setRoleDisabled, updateRole } from '../../../lib/role-admin'

const Id = z.number().int().positive()
const Level = z.enum(['X', '1', '2'])
const Body = z.discriminatedUnion('op', [
  z.object({ op: z.literal('add'), name: z.string().max(64), areaId: Id.nullable().optional() }),
  z.object({ op: z.literal('update'), id: Id, areaId: Id.optional(), hint: z.string().max(255).optional(), baseUnlock: z.boolean().optional(), lockedAll: z.boolean().optional(), leadLevel: z.enum(LEAD_LEVELS).nullable().optional(), leadAreaId: Id.nullable().optional() }),
  z.object({ op: z.literal('lockAll'), id: Id }),
  z.object({ op: z.literal('cap'), id: Id, cap: z.enum(['X', '1', '2', '-']), overrideBans: z.boolean(), dropBase: z.boolean(), note: z.string().max(500), apply: z.boolean() }),
  z.object({ op: z.literal('rename'), id: Id, name: z.string().max(200) }),
  z.object({ op: z.literal('disable'), id: Id, disabled: z.boolean() }),
  z.object({ op: z.literal('delete'), id: Id }),
  z.object({
    op: z.literal('rules'),
    rules: z.array(z.object({
      ifRoleId: Id.nullable(),
      ifLevels: z.array(Level).max(3),
      rankIds: z.array(Id).max(200).optional(),
      rankMode: z.enum(['and', 'or']).optional(),
      thenRoleIds: z.array(Id).max(100),
      thenLevel: Level,
      live: z.boolean().optional(),
      conditions: z.array(z.discriminatedUnion('kind', [
        z.object({ kind: z.literal('roleHours'), roleId: Id, hours: z.number().positive().max(99999), or: z.boolean().optional() }),
        z.object({ kind: z.literal('areaHours'), areaId: Id, type: z.enum(['operation', 'training']), hours: z.number().positive().max(99999), or: z.boolean().optional() }),
        z.object({ kind: z.literal('milestone'), milestoneId: Id, or: z.boolean().optional() }),
        z.object({ kind: z.literal('roleEvents'), roleId: Id, count: z.number().int().positive().max(9999), or: z.boolean().optional() }),
        z.object({ kind: z.literal('areaEvents'), areaId: Id, count: z.number().int().positive().max(9999), or: z.boolean().optional() }),
        z.object({ kind: z.literal('roleUnlock'), roleId: Id, levels: z.array(z.enum(['X', '1', '2', '-'])).min(1).max(4), or: z.boolean().optional() }),
        z.object({ kind: z.literal('lms'), projectId: z.string().min(1).max(128), item: z.enum(['skill', 'badge']), ref: z.string().max(128), name: z.string().max(256), or: z.boolean().optional() }),
      ])).max(20).optional(),
    })).max(500),
    version: z.string().max(32).optional(),
  }),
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
      case 'update': return updateRole(db, actor, body.id, { areaId: body.areaId, hint: body.hint, baseUnlock: body.baseUnlock, lockedAll: body.lockedAll, leadLevel: body.leadLevel, leadAreaId: body.leadAreaId })
      case 'lockAll': return lockRoleForAll(db, actor, body.id)
      case 'cap': return capRoleUnlocks(db, actor, body.id, body, body.apply)
      case 'rename': return renameRole(db, actor, body.id, body.name)
      case 'disable': return setRoleDisabled(db, actor, body.id, body.disabled)
      case 'delete': return deleteRole(db, actor, body.id)
      case 'rules': {
        await saveRules(db, actor, body.rules, body.version)
        // Neue Ausbildungscenter-Regeln gleich anwenden, nicht erst beim nächsten Takt
        const granted = await applyTrainingGrants(db, { actorId: actor.id, von: actor.callsign })
        return { ok: true, granted }
      }
    }
  })) ?? { ok: true }
})
