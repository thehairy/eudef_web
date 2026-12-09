import { MESSAGE_DEFS, MESSAGE_KEYS, renderedProblems } from '@eudef/domain'
import { z } from 'zod'
import { postMessage } from '../../../../lib/discord-bot'
import { buildMessage, MessagesInput, parseMessageInput, sampleVars } from '../../../../lib/discord-messages'
import { botConfigOf } from '../../../../lib/discord-sync'
import { ServiceError } from '../../../../lib/member-admin'

const Body = z.object({
  channelId: z.string().trim().regex(/^\d{5,32}$/, 'Bitte einen Channel wählen.'),
  key: z.enum(MESSAGE_KEYS),
  config: MessagesInput.shape.messages.shape['mission.intro'],
})

/** Discord → Nachrichten: aktuellen Entwurf einer Nachricht mit Beispielwerten in einen Channel senden (Test, nur Superuser) */
export default defineEventHandler(async (event) => {
  await requireSuperuser(event)
  const raw = await readBody(event)
  const rt = await useDiscordRuntime()
  return runService(async () => {
    const body = parseMessageInput(Body, raw)
    if (!rt.config.botToken) throw new ServiceError('Kein Bot-Token eingetragen.', 409)
    const { vars } = await sampleVars(useDb(), String(useRuntimeConfig().public.siteUrl ?? '') || getRequestURL(event).origin)
    // Erwähnung im Test als Text, damit niemand angepingt wird
    const msg = buildMessage(body.config, { ...vars, ...MESSAGE_DEFS[body.key].sample, erwaehnung: '@Beispiel' })
    const problems = renderedProblems(msg)
    if (problems.length) throw new ServiceError(problems.join(' '), 400)
    try {
      await postMessage(botConfigOf(rt), body.channelId, msg)
    }
    catch (e) {
      throw new ServiceError(`Discord: ${(e as Error).message}`, 502)
    }
    return { ok: true }
  })
})
