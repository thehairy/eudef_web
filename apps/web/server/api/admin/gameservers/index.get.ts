import { gameserverKey } from '@eudef/domain'
import { schema as s } from '@eudef/db'
import { ensureLegacyGameserver, listGameservers } from '../../../lib/gameservers'
import { loadStatusSettings } from '../../../lib/status/settings'

/** Adminpanel › Verbindungen › Gameserver: alle Server samt Passwort und letztem Prüfstand */
export default defineEventHandler(async (event) => {
  await requirePermission(event, 'gameserver.manage')
  setHeader(event, 'cache-control', 'no-store')
  const db = useDb()
  await ensureLegacyGameserver(db, useStatusEnv())
  const [servers, states, st] = await Promise.all([listGameservers(db), db.select().from(s.statusService), loadStatusSettings(db)])
  return {
    /** Gameserver-Prüfung im Serverstatus überhaupt an (Verbindungen › Status) */
    checksEnabled: st.gameserver.enabled,
    servers: servers.map((x) => {
      const row = states.find(r => r.key === gameserverKey(x.id))
      return {
        id: x.id,
        name: x.name,
        host: x.host,
        gamePort: x.gamePort,
        queryPort: x.queryPort,
        password: x.password,
        note: x.note,
        isDefault: x.isDefault,
        statusCheck: x.statusCheck,
        disabled: x.disabled,
        state: row?.state ?? null,
        checkedAt: row?.checkedAt?.toISOString() ?? null,
        error: row?.error ?? null,
      }
    }),
  }
})
