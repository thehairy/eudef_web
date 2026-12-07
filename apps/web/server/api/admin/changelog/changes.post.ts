import { z } from 'zod'
import { ensureInboxPull, loadChangeRefs } from '../../../lib/changelog'
import { ensureExtraChange, findDevChange } from '../../../lib/github-changes'

const Body = z.object({ repo: z.string().min(1).max(20), ref: z.string().min(1).max(40) })

/**
 * Redaktion › „Änderung verknüpfen“: Änderung im Eingang sicherstellen (auch ältere als der Abgleich) und ihren
 * Verweis zurückgeben: Portal-PR als Nummer, weitere Repos als ID. Verknüpft wird beim Speichern der Ausgabe.
 */
export default defineEventHandler(async (event) => {
  await requirePermission(event, 'changelog.edit')
  const body = await readValidatedBody(event, Body.parse)
  const db = useDb()
  const found = await findDevChange(db, githubConfig(event), useSecretKey(), body.repo, body.ref)
  if ('error' in found) throw createError({ statusCode: 404, message: found.error, data: { message: found.error } })
  const { change, extra, portal } = found
  if (extra) {
    const id = await ensureExtraChange(db, extra, change)
    return { change: id, ref: (await loadChangeRefs(db, [id]))[id] ?? null }
  }
  const pull = portal?.entries.find(p => p.number === change.number)
  if (!pull) throw createError({ statusCode: 404, message: `PR ${change.label} ist nicht gemergt.`, data: { message: `PR ${change.label} ist nicht gemergt.` } })
  await ensureInboxPull(db, pull)
  return { number: pull.number }
})
