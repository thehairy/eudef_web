import { MessageTemplatesInput, parseMessageInput, saveMessageTemplates } from '../../../../lib/discord-messages'

/** 06.8 Discord → Nachrichten speichern; offene Missions-Channels übernehmen die Änderung beim nächsten Takt */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  const raw = await readBody(event)
  return { templates: await runService(() => saveMessageTemplates(useDb(), actorOf(auth), parseMessageInput(MessageTemplatesInput, raw))) }
})
