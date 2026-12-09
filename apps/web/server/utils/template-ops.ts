import { z } from 'zod'
import type { StoredGroup } from '@eudef/db'
import type { H3Event } from 'h3'
import { deletePreset, deleteTeamSet, saveLimits, savePresetGroup, saveTeamSet, setPresetDisabled, setStandardTeamSet, setTeamSetDisabled } from '../lib/mission-admin'

export const TemplateOp = z.discriminatedUnion('op', [
  z.object({ op: z.literal('saveSet'), id: z.number().int().positive().nullable(), name: z.string().max(128), groups: GroupsSchema, radio: ListRadioSchema.nullable().optional() }),
  z.object({ op: z.literal('deleteSet'), id: z.number().int().positive() }),
  z.object({ op: z.literal('standard'), id: z.number().int().positive() }),
  z.object({ op: z.literal('savePreset'), group: GroupSchema }),
  z.object({ op: z.literal('deletePreset'), id: z.number().int().positive() }),
  z.object({ op: z.literal('disableSet'), id: z.number().int().positive(), disabled: z.boolean() }),
  z.object({ op: z.literal('disablePreset'), id: z.number().int().positive(), disabled: z.boolean() }),
  z.object({
    op: z.literal('limits'),
    limits: z.array(z.object({
      roleIds: z.array(z.number().int().positive()).max(50),
      perRole: z.boolean(),
      scope: z.enum(['mission', 'team', 'gruppe', 'trupp', 'fuehrung']),
      min: z.number().int().min(0).max(999).nullable(),
      max: z.number().int().min(0).max(999).nullable(),
      note: z.string().max(255),
    })).max(200),
  }),
])

/** Vorlagen-Aktion für 06.1 (owner null) oder 02.1 (eigene) */
export async function runTemplateOp(event: H3Event, auth: MemberAuth, owner: number | null) {
  const body = await readValidatedBody(event, TemplateOp.parse)
  const db = useDb()
  const actor = actorOf(auth)
  return runService(async () => {
    switch (body.op) {
      case 'saveSet': return saveTeamSet(db, actor, owner, { id: body.id, name: body.name, groups: body.groups as StoredGroup[], radio: body.radio })
      case 'deleteSet': return deleteTeamSet(db, actor, owner, body.id)
      case 'standard':
        if (owner !== null) throw createError({ statusCode: 403, statusMessage: 'Nicht erlaubt' })
        return setStandardTeamSet(db, actor, body.id)
      case 'savePreset': return savePresetGroup(db, actor, owner, body.group as StoredGroup)
      case 'deletePreset': return deletePreset(db, actor, owner, body.id)
      case 'disableSet': return setTeamSetDisabled(db, actor, owner, body.id, body.disabled)
      case 'disablePreset': return setPresetDisabled(db, actor, owner, body.id, body.disabled)
      case 'limits':
        if (owner !== null) throw createError({ statusCode: 403, statusMessage: 'Nicht erlaubt' })
        return saveLimits(db, actor, body.limits)
    }
  })
}
