import { endWriteMode } from '../../../../lib/db-write'

/** 06 Datenbank › Schreibmodus beenden */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  await endWriteMode(useDb(), actorOf(auth))
  return { ok: true }
})
