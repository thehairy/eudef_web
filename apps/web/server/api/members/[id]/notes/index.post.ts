import { z } from 'zod'
import { addNote } from '../../../../lib/member-admin'

const Body = z.object({ text: z.string().trim().min(1, 'Die Notiz ist leer.').max(5000) })

/** Interne Notizen (DO-09) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'person.notes')
  const { text } = await readValidatedBody(event, Body.parse)
  await runService(() => addNote(useDb(), actorOf(auth), idParam(event), text))
  return { ok: true }
})
