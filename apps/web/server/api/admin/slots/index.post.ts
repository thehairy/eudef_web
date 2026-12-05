/** 06.1 Slotvorlagen speichern */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'slots.templates')
  return (await runTemplateOp(event, auth, null)) ?? { ok: true }
})
