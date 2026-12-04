/** 02.1 Meine Vorlagen speichern */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'slots.own')
  return (await runTemplateOp(event, auth, auth.memberId)) ?? { ok: true }
})
