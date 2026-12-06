import { inspectGuild } from '../../../lib/discord-admin'
import { invalidateDiscordCache } from '../../../lib/discord-settings'

/** 06.8 Discord: Verbindung testen; liefert Bot, Server, Rollen, Kategorien und Text-Channels für die Auswahllisten */
export default defineEventHandler(async (event) => {
  await requireSuperuser(event)
  invalidateDiscordCache()
  return runService(async () => inspectGuild(await useDiscordRuntime()))
})
