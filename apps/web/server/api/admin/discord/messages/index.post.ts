import { MessagesInput, parseMessageInput, saveMessageConfigs } from '../../../../lib/discord-messages'

/** Discord → Nachrichten speichern; offene Missions-Channels übernehmen eine geänderte erste Nachricht beim nächsten Takt */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'discord.manage')
  const raw = await readBody(event)
  return { configs: await runService(() => saveMessageConfigs(useDb(), actorOf(auth), parseMessageInput(MessagesInput, raw))) }
})
