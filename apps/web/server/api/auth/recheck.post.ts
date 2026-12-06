import { updateGuildStatus } from '../../lib/accounts'
import { DiscordError, fetchGuildStatusByBot } from '../../lib/discord'

/**
 * „Freischaltung erneut prüfen“ (ZK-10). Mit Bot-Token fragt der Server Discord direkt;
 * ohne Bot (bis Phase 9) meldet er, dass ein kurzer erneuter Login über Discord nötig ist.
 */
export default defineEventHandler(async (event) => {
  const auth = await requireAuth(event, ['locked', 'guest', 'claim_pending'])
  const cfg = await useDiscordConfig()
  if (!cfg.botToken || !cfg.guildId) {
    return { relogin: '/auth/discord?pruefen=1' }
  }
  try {
    const status = await fetchGuildStatusByBot(cfg, auth.discordId)
    await updateGuildStatus(useDb(), auth.discordId, status)
  }
  catch (error) {
    if (error instanceof DiscordError) throw createError({ statusCode: 502, statusMessage: 'Discord ist gerade nicht erreichbar.' })
    throw error
  }
  return { relogin: null }
})
