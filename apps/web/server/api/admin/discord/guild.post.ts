import { z } from 'zod'
import { inspectGuild } from '../../../lib/discord-admin'
import { invalidateDiscordCache } from '../../../lib/discord-settings'

const Body = z.object({
  /** Server-ID aus dem Formular, auch ungespeichert; leer = gespeicherter Wert */
  guildId: z.string().trim().regex(/^(\d{5,32})?$/, 'Discord-IDs bestehen nur aus Ziffern').optional(),
  /** Neu eingetipptes Bot-Token, noch nicht gespeichert; leer = gespeichertes Token */
  botToken: z.string().trim().max(200).optional(),
})

/** 06.8 Discord: Verbindung testen; liefert Bot, Server, Rollen, Kategorien, Text-Channels und Foren für die Auswahllisten */
export default defineEventHandler(async (event) => {
  await requirePermission(event, 'discord.manage')
  const body = await readValidatedBody(event, b => Body.parse(b ?? {}))
  invalidateDiscordCache()
  return runService(async () => inspectGuild(await useDiscordRuntime(), undefined, body))
})
