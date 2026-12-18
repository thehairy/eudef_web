import { syncDiscordRoles } from '../../../lib/discord-sync'
import { ServiceError } from '../../../lib/member-admin'

/** 06.8 Discord: Vorschau des Rollen-Abgleichs (ändert nichts) */
export default defineEventHandler(async (event) => {
  await requirePermission(event, 'discord.manage')
  const rt = await useDiscordRuntime()
  if (!rt.config.botToken) throw createError({ statusCode: 409, statusMessage: 'Kein Bot-Token eingetragen.' })
  return runService(async () => {
    try {
      const res = await syncDiscordRoles(useDb(), rt, { dryRun: true })
      return { changes: res.changes, notOnServer: res.notOnServer, errors: res.errors }
    }
    catch (e) {
      throw new ServiceError(`Discord: ${(e as Error).message}`, 502)
    }
  })
})
