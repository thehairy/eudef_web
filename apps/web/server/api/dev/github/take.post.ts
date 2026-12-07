import { z } from 'zod'
import { changelogInboxAction, ensureInboxPull } from '../../../lib/changelog'
import { ensureExtraChange, findDevChange } from '../../../lib/github-changes'
import { ServiceError } from '../../../lib/member-admin'

const Body = z.object({ repo: z.string().min(1).max(20), ref: z.string().min(1).max(40) })

/** 03 GitHub → Changelog: Änderung eines Repos als Punkt in den neuesten Entwurf übernehmen (Superuser) */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  const body = await readValidatedBody(event, Body.parse)
  const db = useDb()
  const found = await findDevChange(db, githubConfig(event), useSecretKey(), body.repo, body.ref)
  if ('error' in found) throw createError({ statusCode: 404, message: found.error, data: { message: found.error } })
  const { change, extra, portal } = found
  return runService(async () => {
    if (extra) {
      const id = await ensureExtraChange(db, extra, change)
      return changelogInboxAction(db, actorOf(auth), { op: 'take', change: id })
    }
    const pull = portal?.entries.find(p => p.number === change.number)
    if (!pull) throw new ServiceError(`PR ${change.label} ist nicht gemergt.`, 404)
    await ensureInboxPull(db, pull)
    return changelogInboxAction(db, actorOf(auth), { op: 'take', number: pull.number })
  })
})
