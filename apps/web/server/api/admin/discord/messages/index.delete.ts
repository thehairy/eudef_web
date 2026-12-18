import { resetMessageConfigs } from '../../../../lib/discord-messages'

/** Discord → Nachrichten: alle auf den Standard zurücksetzen */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'discord.manage')
  return { configs: await runService(() => resetMessageConfigs(useDb(), actorOf(auth))) }
})
