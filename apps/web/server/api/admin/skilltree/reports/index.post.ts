import { z } from 'zod'
import { deleteSkilltreeReport, saveSkilltreeReport } from '../../../../lib/skilltree-reports'

const Id = z.number().int().positive()
const Condition = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('roleHours'), roleId: Id, hours: z.number().positive().max(99999), or: z.boolean().optional() }),
  z.object({ kind: z.literal('roleEvents'), roleId: Id, count: z.number().int().positive().max(9999), or: z.boolean().optional() }),
  z.object({ kind: z.literal('areaEvents'), areaId: Id, count: z.number().int().positive().max(9999), or: z.boolean().optional() }),
  z.object({ kind: z.literal('areaHours'), areaId: Id, type: z.enum(['operation', 'training']), hours: z.number().positive().max(99999), or: z.boolean().optional() }),
  z.object({ kind: z.literal('milestone'), milestoneId: Id, or: z.boolean().optional() }),
])
const Report = z.object({
  areaId: Id,
  lmsProjectId: z.string().min(1).max(128),
  lmsSkillId: z.string().min(1).max(128),
  lmsName: z.string().max(256).optional(),
  conditions: z.array(Condition).min(1).max(20),
})
const Body = z.discriminatedUnion('op', [
  z.object({ op: z.literal('add'), report: Report }),
  z.object({ op: z.literal('update'), id: Id, report: Report }),
  z.object({ op: z.literal('delete'), id: Id }),
])

/** Ausbildungscenter: Skilltree-Meldungen anlegen, ändern, löschen (wer die Bedingung beim Speichern erfüllt = Altbestand) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'slots.templates')
  const body = await readValidatedBody(event, Body.parse)
  const db = useDb()
  const actor = actorOf(auth)
  return (await runService(async () => {
    switch (body.op) {
      case 'add': return saveSkilltreeReport(db, useSkilltreeEnv(), actor, null, body.report)
      case 'update': return saveSkilltreeReport(db, useSkilltreeEnv(), actor, body.id, body.report)
      case 'delete': return deleteSkilltreeReport(db, actor, body.id)
    }
  })) ?? { ok: true }
})
