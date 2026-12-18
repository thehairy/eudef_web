import { MESSAGE_DEFS, MESSAGE_KEYS, renderedProblems } from '@eudef/domain'
import { z } from 'zod'
import { postMessage, sendDirect } from '../../../../lib/discord-bot'
import { buildMessage, MessagesInput, parseMessageInput, sampleVars, settingsPingRole } from '../../../../lib/discord-messages'
import { botConfigOf } from '../../../../lib/discord-sync'
import { ServiceError } from '../../../../lib/member-admin'

const Id = z.string().trim().regex(/^\d{5,32}$/)
const Body = z.object({
  /** Test in einen Channel … */
  channelId: Id.or(z.literal('')).default(''),
  /** … oder als Direktnachricht an diese Discord-Nutzer-ID (Ziel „Direktnachricht“) */
  userId: Id.or(z.literal('')).default(''),
  key: z.enum(MESSAGE_KEYS),
  config: MessagesInput.shape.messages.shape['mission.intro'],
})

/** Discord → Nachrichten: aktuellen Entwurf einer Nachricht mit Beispielwerten in einen Channel senden (Test) */
export default defineEventHandler(async (event) => {
  await requirePermission(event, 'discord.manage')
  const raw = await readBody(event)
  const rt = await useDiscordRuntime()
  return runService(async () => {
    const body = parseMessageInput(Body, raw)
    if (!body.channelId && !body.userId) throw new ServiceError(body.config.delivery === 'dm' ? 'Bitte eine Discord-Nutzer-ID angeben.' : 'Bitte einen Channel wählen.', 400)
    if (!rt.config.botToken) throw new ServiceError('Kein Bot-Token eingetragen.', 409)
    const { vars } = await sampleVars(useDb(), String(useRuntimeConfig().public.siteUrl ?? '') || getRequestURL(event).origin)
    // Wie im Echtbetrieb mit Ping (Auswahl und Erwähnungen aus der Vorlage), damit man ihn prüfen kann; {erwaehnung} als
    // Text, damit keine Beispielperson angepingt wird; Direktnachricht ohne Ping
    const msg = buildMessage(body.config, { ...vars, ...MESSAGE_DEFS[body.key].sample, erwaehnung: body.userId ? '' : '@Beispiel' }, {
      dm: !!body.userId,
      pingRoleId: (await settingsPingRole(useDb(), body.key)) || undefined,
    })
    const problems = renderedProblems(msg)
    if (problems.length) throw new ServiceError(problems.join(' '), 400)
    try {
      if (body.userId) await sendDirect(botConfigOf(rt), body.userId, msg)
      else await postMessage(botConfigOf(rt), body.channelId, msg)
    }
    catch (e) {
      throw new ServiceError(`Discord: ${(e as Error).message}`, 502)
    }
    return { ok: true }
  })
})
