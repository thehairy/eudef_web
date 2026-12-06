import { loadChangelog } from '../../lib/changelog'
import { loadStoredSettings } from '../../lib/discord-settings'

/** 07 Changelog für alle Mitglieder; pflegen darf ihn, wer changelog.edit hat */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const db = useDb()
  const canEdit = auth.permissions.includes('changelog.edit')
  const discord = canEdit ? await loadStoredSettings(db) : null
  return {
    entries: await loadChangelog(db),
    canEdit,
    /** „Auf Discord posten“ nur, wenn unter 06.8 eingerichtet */
    canPostDiscord: Boolean(discord?.enabled && discord.changelog.enabled && discord.changelog.channelId),
  }
})
