import { testTsConnection } from '../../../lib/teamspeak/admin'

/** 06.7: Verbindung testen (anmelden, Server wählen, zählen) */
export default defineEventHandler(async (event) => {
  await requirePermission(event, 'teamspeak.manage')
  return testTsConnection(useDb(), useTsEnv())
})
