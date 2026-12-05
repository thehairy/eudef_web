import { z } from 'zod'
import { INTERVIEW_MAX_OPTIONS } from '@eudef/domain'
import { requestInterview } from '../../../lib/interviews'

const Body = z.object({
  options: z.array(z.iso.datetime()).min(1, 'Bitte wähle mindestens einen Termin.').max(INTERVIEW_MAX_OPTIONS),
  note: z.string().max(500).optional().default(''),
})

/** Wunschtermine anfragen; ein Prüfer bestätigt einen davon */
export default defineEventHandler(async (event) => {
  const auth = await requireAuth(event, ['guest', 'claim_pending', 'locked'])
  const body = await readValidatedBody(event, Body.parse)
  const id = await runService(() => requestInterview(useDb(), { discordId: auth.discordId, discordName: auth.discord?.name ?? '' }, body))
  return { id }
})
