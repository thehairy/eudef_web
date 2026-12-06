import { z } from 'zod'
import { saveTsConnection } from '../../../lib/teamspeak/config'

const port = z.number().int().min(1).max(65535)
const Body = z.object({
  enabled: z.boolean(),
  host: z.string().trim().max(255),
  queryPort: port,
  serverPort: port,
  queryUser: z.string().trim().max(128),
  /** Fehlt = unverändert; '' = gespeichertes Passwort löschen */
  password: z.string().max(256).optional(),
  nickname: z.string().trim().max(30),
})

/** 06.7: Zugangsdaten und Schalter An/Aus – nur Superuser */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'teamspeak.manage')
  if (!auth.card.isSuperuser) throw createError({ statusCode: 403, statusMessage: 'Nur für Superuser' })
  const body = await readValidatedBody(event, Body.parse)
  await runService(() => saveTsConnection(useDb(), { id: auth.memberId, isSuperuser: true }, body, useTsEnv().secretKey))
  return { ok: true }
})
