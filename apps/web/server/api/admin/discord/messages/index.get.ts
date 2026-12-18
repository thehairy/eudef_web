import { MESSAGE_CATALOG, MESSAGE_GROUPS } from '@eudef/domain'
import { loadMessageConfigs, sampleVars } from '../../../../lib/discord-messages'

/** Discord → Nachrichten: alle Nachrichten mit Einstellung, Katalog (Standard, Platzhalter) und Beispielwerten */
export default defineEventHandler(async (event) => {
  await requirePermission(event, 'discord.manage')
  const db = useDb()
  // Ohne eingestellte Adresse (lokal) die Adresse der Anfrage, damit Links in der Vorschau stimmen
  const siteUrl = String(useRuntimeConfig().public.siteUrl ?? '') || getRequestURL(event).origin
  const [configs, sample] = await Promise.all([loadMessageConfigs(db), sampleVars(db, siteUrl)])
  return { configs, catalog: MESSAGE_CATALOG, groups: MESSAGE_GROUPS, sample }
})
