import { gameserverKey } from '@eudef/domain'
import { schema as s } from '@eudef/db'
import { ensureLegacyGameserver, listGameservers, publicServer } from '../../lib/gameservers'

/** Gameserver für Mitglieder (Lexikon, Dashboard): Name, Adresse, Zustand – ohne Passwort, ohne ausgeblendete */
export default defineEventHandler(async (event) => {
  await requireMember(event)
  const db = useDb()
  await ensureLegacyGameserver(db, useStatusEnv())
  const [servers, states] = await Promise.all([listGameservers(db), db.select({ key: s.statusService.key, state: s.statusService.state }).from(s.statusService)])
  return servers.filter(x => !x.disabled).map(x => ({ ...publicServer(x), state: states.find(r => r.key === gameserverKey(x.id))?.state ?? null }))
})
