import { listSubscriptions, loadVapid } from '../../lib/push'

/** Öffentlicher Schlüssel für das Abo im Browser und die eigenen Geräte; publicKey null = Push nicht eingerichtet */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const db = useDb()
  const vapid = await loadVapid(db, useSecretKey())
  return { publicKey: vapid?.publicKey ?? null, devices: await listSubscriptions(db, auth.memberId) }
})
