import { messageProblems } from '@eudef/domain'
import { z } from 'zod'
import { botConfigOf } from '../../../../lib/discord-sync'
import { postMessage } from '../../../../lib/discord-bot'
import { MessageComponents, parseMessageInput, renderFor, sampleVars } from '../../../../lib/discord-messages'
import { ServiceError } from '../../../../lib/member-admin'

const Body = z.object({
  channelId: z.string().trim().regex(/^\d{5,32}$/, 'Bitte einen Channel wählen.'),
  components: MessageComponents,
})

/** 06.8 Discord → Nachrichten: aktuellen Entwurf mit Beispielwerten in einen Channel senden (Test, nur Superuser) */
export default defineEventHandler(async (event) => {
  await requireSuperuser(event)
  const raw = await readBody(event)
  const rt = await useDiscordRuntime()
  return runService(async () => {
    const body = parseMessageInput(Body, raw)
    if (!rt.config.botToken) throw new ServiceError('Kein Bot-Token eingetragen.', 409)
    const { vars } = await sampleVars(useDb(), String(useRuntimeConfig().public.siteUrl ?? '') || getRequestURL(event).origin)
    const components = renderFor(body.components, vars)
    const problems = messageProblems(components)
    if (problems.length) throw new ServiceError(problems.join(' '), 400)
    try {
      await postMessage(botConfigOf(rt), body.channelId, { components })
    }
    catch (e) {
      throw new ServiceError(`Discord: ${(e as Error).message}`, 502)
    }
    return { ok: true }
  })
})
