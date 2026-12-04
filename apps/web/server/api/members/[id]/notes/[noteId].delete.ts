import { deleteNote } from '../../../../lib/member-admin'

export default defineEventHandler(async (event) => {
  await requirePermission(event, 'person.notes')
  await runService(() => deleteNote(useDb(), idParam(event), idParam(event, 'noteId')))
  return { ok: true }
})
