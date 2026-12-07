import { loadTsConfig, missingConnection } from '../../../lib/teamspeak/config'
import { loadSkilltree } from '../../../lib/skilltree'
import { gameserverTarget, loadStatusSettings } from '../../../lib/status/settings'
import { statusPage } from '../../../lib/status/views'

/** Adminpanel › Verbindungen › Status: Meldungen (status.manage); Einstellungen und Vorbelegung nur für Superuser */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'status.manage')
  setHeader(event, 'cache-control', 'no-store')
  const db = useDb()
  const page = await statusPage(db, 'manager', { memberId: auth.memberId })
  if (!auth.card.isSuperuser) return { page, superuser: false as const, settings: null, defaults: null }
  const settings = await loadStatusSettings(db)
  const env = useStatusEnv()
  const ts = await loadTsConfig(db, useTsEnv())
  const fromEnv = gameserverTarget({ ...settings, gameserver: { ...settings.gameserver, host: '', queryPort: null } }, env)
  return {
    page,
    superuser: true as const,
    settings,
    defaults: {
      gameserver: fromEnv ? `${fromEnv.host}:${fromEnv.port}` : '',
      skilltreeUrl: (await loadSkilltree(db, { defaultUrl: env.skilltreeUrl, secretKey: '' })).url,
      teamspeak: ts.enabled && !missingConnection(ts) ? `${ts.host}:${ts.queryPort}` : '',
    },
  }
})
