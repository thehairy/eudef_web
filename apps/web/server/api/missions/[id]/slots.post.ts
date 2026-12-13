import { z } from 'zod'
import type { StoredGroup } from '@eudef/db'
import { previewSlotEdit, saveSlotEdit } from '../../../lib/mission-actions'

const Body = z.object({ groups: GroupsSchema, limitsOverridden: z.boolean(), limitsFree: z.boolean().optional(), announce: z.boolean().default(false), approvalNote: z.string().max(1000).optional(), preview: z.boolean().default(false) })

/** Slotliste im Zeus-Modus prüfen bzw. speichern (ME-20, ME-21) */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const body = await readValidatedBody(event, Body.parse)
  const input = { ...body, groups: body.groups as StoredGroup[] }
  if (body.preview) {
    const r = await runService(() => previewSlotEdit(useDb(), viewerOf(auth), idParam(event), input))
    return { review: r.review, limitErrors: r.limitErrors, limitHints: r.limitHints, needsApproval: r.needsApproval, approvalIssues: r.approvalIssues }
  }
  return runService(() => saveSlotEdit(useDb(), viewerOf(auth), idParam(event), input))
})
