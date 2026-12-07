import { DbLogQuery, loadQueryLog } from '../../../lib/db-console'

/** 06 Datenbank › Protokoll: alle Abfragen, neueste zuerst; im Portal nicht löschbar (nur Superuser) */
export default defineEventHandler(async (event) => {
  await requireSuperuser(event)
  const query = await getValidatedQuery(event, DbLogQuery.parse)
  return loadQueryLog(useDb(), query)
})
