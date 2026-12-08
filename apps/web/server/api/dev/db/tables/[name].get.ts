import { loadTableDetail, useReadTarget } from '../../../../lib/db-console'
import { DbConnectionParam } from '../../../../lib/db-connections'

/** 06 Datenbank › Schema: Spalten, Indizes, Beziehungen und CREATE TABLE einer Tabelle (nur Superuser) */
export default defineEventHandler(async (event) => {
  await requireSuperuser(event)
  const name = String(getRouterParam(event, 'name') ?? '')
  return runService(async () => loadTableDetail(await useReadTarget(DbConnectionParam.parse(getQuery(event).c)), name))
})
