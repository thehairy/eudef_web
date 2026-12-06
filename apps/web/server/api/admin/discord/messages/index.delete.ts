import { resetMessageTemplates } from '../../../../lib/discord-messages'

/** 06.8 Discord → Nachrichten auf den Standard zurücksetzen */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  return { templates: await runService(() => resetMessageTemplates(useDb(), actorOf(auth))) }
})
