import { loadPresenceBoard, logPresenceView } from '../../../lib/presence-live'

/** Entwicklerportal › 11 Im Portal (nur Superuser): wer wo im Portal ist, Spur, Verlauf, Deploy-Zeitpunkt */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  setHeader(event, 'cache-control', 'no-store')
  const db = useDb()
  const board = await loadPresenceBoard(db, String(useRuntimeConfig().app.buildId ?? ''))
  if (board.settings.log && getQuery(event).poll !== '1') await logPresenceView(db, auth.memberId)
  return { ...board, me: auth.memberId }
})
