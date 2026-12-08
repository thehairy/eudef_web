import { canBackup, lastBackup } from '../../../../lib/db-backup'

/** Darf ich eine Sicherung ziehen, und wann war die letzte? */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  const db = useDb()
  return { allowed: await canBackup(db, actorOf(auth)), last: await lastBackup(db) }
})
