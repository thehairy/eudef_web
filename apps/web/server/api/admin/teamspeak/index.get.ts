import { tsAdminData } from '../../../lib/teamspeak/admin'

/** 06.7 TeamSpeak: Stand, Servergruppen-Zuordnung, In-Game-Channels, verknüpfte Konten */
export default defineEventHandler(async (event) => {
  await requirePermission(event, 'teamspeak.manage')
  return { ...await tsAdminData(useDb(), useTsEnv()), canEditConnection: true }
})
