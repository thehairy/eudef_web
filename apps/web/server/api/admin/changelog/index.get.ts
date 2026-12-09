import { githubReady } from '../../../lib/changelog-github'
import { loadChangelogEditor } from '../../../lib/changelog'
import { messageConfig } from '../../../lib/discord-messages'
import { loadStoredSettings } from '../../../lib/discord-settings'
import { loadRepoViews } from '../../../lib/github-repos'

/** 07.1 Redaktion: Entwürfe, veröffentlichte Ausgaben und Eingang aus GitHub (Recht „Changelog pflegen“) */
export default defineEventHandler(async (event) => {
  await requirePermission(event, 'changelog.edit')
  const db = useDb()
  const [discord, tpl] = await Promise.all([loadStoredSettings(db), messageConfig(db, 'portal.changelog')])
  const cfg = githubConfig(event)
  return {
    ...(await loadChangelogEditor(db)),
    /** Discord-Kanal unter Verbindungen → Discord eingerichtet */
    discordReady: Boolean(discord.enabled && tpl && (tpl.channelId || discord.changelog.channelId)),
    githubReady: githubReady(cfg),
    repoUrl: githubReady(cfg) ? `https://github.com/${cfg.repo}` : '',
    /** Repos mit Thema und Farbe (Chips an Verweisen und im Eingang) */
    repos: (await loadRepoViews(db, cfg)).map(r => ({ key: r.key, theme: r.theme, color: r.color, repo: r.repo })),
  }
})
