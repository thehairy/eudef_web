import { DEFAULT_MESSAGE_TEMPLATES, MESSAGE_PLACEHOLDERS } from '@eudef/domain'
import { loadMessageTemplates, sampleVars } from '../../../../lib/discord-messages'

/** 06.8 Discord → Nachrichten: Vorlagen, Standard, Platzhalter und Beispielwerte für die Vorschau (nur Superuser) */
export default defineEventHandler(async (event) => {
  await requireSuperuser(event)
  const db = useDb()
  // Ohne eingestellte Adresse (lokal) die Adresse der Anfrage, damit Links in der Vorschau stimmen
  const siteUrl = String(useRuntimeConfig().public.siteUrl ?? '') || getRequestURL(event).origin
  const [templates, sample] = await Promise.all([loadMessageTemplates(db), sampleVars(db, siteUrl)])
  return { templates, defaults: DEFAULT_MESSAGE_TEMPLATES, placeholders: MESSAGE_PLACEHOLDERS, sample }
})
