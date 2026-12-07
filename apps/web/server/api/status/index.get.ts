import { statusPage } from '../../lib/status/views'

/** 05.3 Serverstatus für Mitglieder; mit „Serverstatus: Meldungen schreiben“ zusätzlich Fehlertexte */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  setHeader(event, 'cache-control', 'no-store')
  const manager = auth.permissions.includes('status.manage')
  return { ...await statusPage(useDb(), manager ? 'manager' : 'member', { memberId: auth.memberId }), manager }
})
