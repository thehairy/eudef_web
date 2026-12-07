import { githubReady } from '../../../lib/changelog-github'
import { loadChangelogEditor } from '../../../lib/changelog'
import { loadStoredSettings } from '../../../lib/discord-settings'

/** 07.2 Redaktion: Entwürfe, veröffentlichte Ausgaben und Eingang aus GitHub (Recht „Changelog pflegen“) */
export default defineEventHandler(async (event) => {
  await requirePermission(event, 'changelog.edit')
  const db = useDb()
  const discord = await loadStoredSettings(db)
  const cfg = githubConfig(event)
  return {
    ...(await loadChangelogEditor(db)),
    /** Discord-Kanal unter Verbindungen → Discord eingerichtet */
    discordReady: Boolean(discord.enabled && discord.changelog.enabled && discord.changelog.channelId),
    githubReady: githubReady(cfg),
    repoUrl: githubReady(cfg) ? `https://github.com/${cfg.repo}` : '',
  }
})
