import { z } from 'zod'
import { addChangelog, ChangelogInput, deleteChangelog, updateChangelog } from '../../../lib/changelog'

const Body = z.discriminatedUnion('op', [
  z.object({ op: z.literal('add'), entry: ChangelogInput }),
  z.object({ op: z.literal('update'), id: z.number().int().positive(), entry: ChangelogInput }),
  z.object({ op: z.literal('delete'), id: z.number().int().positive() }),
])

/** 07 Changelog pflegen: Recht „Changelog pflegen“ (changelog.edit) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'changelog.edit')
  const body = await readValidatedBody(event, Body.parse)
  const db = useDb()
  const actor = actorOf(auth)
  return runService(async () => {
    switch (body.op) {
      case 'add': return addChangelog(db, actor, body.entry)
      case 'update': return updateChangelog(db, actor, body.id, body.entry)
      case 'delete': return deleteChangelog(db, actor, body.id)
    }
  })
})
