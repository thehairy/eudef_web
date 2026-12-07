import { saveStatusSettings, StatusSettingsInput } from '../../../lib/status/settings'

/** Prüfungen, Discord und öffentliche Seite – nur Superuser */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  const body = await readValidatedBody(event, StatusSettingsInput.parse)
  await runService(() => saveStatusSettings(useDb(), actorOf(auth), body))
  return { ok: true }
})
