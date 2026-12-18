import { DiscordSettingsInput, saveDiscordSettings, settingsView } from '../../../lib/discord-settings'

/** 06.8 Discord speichern: Hauptschalter, Zugangsdaten (Token/Secret verschlüsselt), Funktionen und Channels */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'discord.manage')
  const body = await readValidatedBody(event, DiscordSettingsInput.parse)
  const next = await runService(() => saveDiscordSettings(useDb(), actorOf(auth), body, useSecretKey()))
  return { settings: settingsView(next, useEnvDiscordConfig(), useSecretKey()) }
})
