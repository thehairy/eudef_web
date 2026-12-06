import { autoMapRanks } from '../../../../lib/teamspeak/admin'

/** 06.7: Ränge nach gleichnamigen Servergruppen zuordnen */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'teamspeak.manage')
  return runService(() => autoMapRanks(useDb(), { id: auth.memberId }))
})
