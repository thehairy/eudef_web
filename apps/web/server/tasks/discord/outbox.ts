import { processOutbox } from '../../lib/outbox'

/** Discord-DMs aus der Outbox verschicken (jede Minute, siehe nuxt.config `scheduledTasks`) */
export default defineTask({
  meta: { name: 'discord:outbox', description: 'Discord-Direktnachrichten aus der Outbox verschicken' },
  run() {
    return withHeartbeat('discord:outbox', async () => {
      const res = await processOutbox(useDb(), useDiscordConfig())
      if (res.sent || res.failed) console.info(`[discord:outbox] ${res.sent} DMs verschickt, ${res.failed} verworfen`)
      return { result: res }
    })
  },
})
