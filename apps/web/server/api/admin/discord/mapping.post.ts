import { applyMapping, discordMappings, MappingAction } from '../../../lib/discord-admin'

/** 06.8 Discord: Zuordnung Rang/Laufbahn/Dienstposten/OE/alle Mitglieder → Discord-Rolle anlegen oder löschen */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'discord.manage')
  const body = await readValidatedBody(event, MappingAction.parse)
  const db = useDb()
  await runService(() => applyMapping(db, actorOf(auth), body))
  return { mappings: await discordMappings(db) }
})
