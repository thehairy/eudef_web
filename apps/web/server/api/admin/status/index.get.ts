import { loadTsConfig, missingConnection } from '../../../lib/teamspeak/config'
import { loadSkilltree } from '../../../lib/skilltree'
import { STATUS_SERVICE_LABEL, STATUS_SERVICES, gameserverKey } from '@eudef/domain'
import { ensureLegacyGameserver, listGameservers } from '../../../lib/gameservers'
import { loadStatusSettings } from '../../../lib/status/settings'
import { statusPage } from '../../../lib/status/views'

/** Adminpanel › Verbindungen › Status: Meldungen (status.manage); Einstellungen und Vorbelegung nur für Superuser */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'status.manage')
  setHeader(event, 'cache-control', 'no-store')
  const db = useDb()
  const env = useStatusEnv()
  await ensureLegacyGameserver(db, env)
  const page = await statusPage(db, 'manager', { memberId: auth.memberId })
  const servers = (await listGameservers(db)).filter(x => !x.disabled)
  /** Dienste zur Auswahl bei Meldungen: TeamSpeak, je Gameserver, Skilltree, Portal */
  const serviceOptions = [
    { key: 'teamspeak', label: STATUS_SERVICE_LABEL.teamspeak },
    ...servers.map(x => ({ key: gameserverKey(x.id), label: x.name })),
    ...STATUS_SERVICES.filter(k => k !== 'teamspeak').map(k => ({ key: k as string, label: STATUS_SERVICE_LABEL[k] })),
  ]
  if (!auth.card.isSuperuser) return { page, serviceOptions, superuser: false as const, settings: null, defaults: null }
  const settings = await loadStatusSettings(db)
  const ts = await loadTsConfig(db, useTsEnv())
  return {
    page,
    serviceOptions,
    superuser: true as const,
    settings,
    defaults: {
      /** Anzahl Server mit „Status prüfen“ */
      gameservers: servers.filter(x => x.statusCheck).length,
      skilltreeUrl: (await loadSkilltree(db, { defaultUrl: env.skilltreeUrl, secretKey: '' })).url,
      teamspeak: ts.enabled && !missingConnection(ts) ? `${ts.host}:${ts.queryPort}` : '',
    },
  }
})
