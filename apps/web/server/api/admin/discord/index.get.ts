import { discordHealth, discordMappings, mappingSources } from '../../../lib/discord-admin'
import { loadStoredSettings, settingsView } from '../../../lib/discord-settings'

/** 06.8 Discord: Einstellungen ohne Geheimnisse, Zuordnungen, Auswahllisten, Stand der Jobs (nur Superuser) */
export default defineEventHandler(async (event) => {
  await requireSuperuser(event)
  const db = useDb()
  const [stored, mappings, sources, health] = await Promise.all([loadStoredSettings(db), discordMappings(db), mappingSources(db), discordHealth(db)])
  return {
    settings: settingsView(stored, useEnvDiscordConfig(), useSecretKey()),
    mappings,
    sources,
    health,
    siteUrl: String(useRuntimeConfig().public.siteUrl ?? ''),
  }
})
