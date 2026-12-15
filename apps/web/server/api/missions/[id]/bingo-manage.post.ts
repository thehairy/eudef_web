import { z } from 'zod'
import { bingoManageMark } from '../../../lib/bingo'

const Body = z.object({ memberId: z.number().int().positive(), ref: z.string().max(24), on: z.boolean() })

/** Bingo-Verwaltung hakt für eine Person ab oder nimmt eine Abhakung zurück (Superuser und Recht bingo.manage) */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  if (auth.viewAs) throw createError({ statusCode: 403, statusMessage: 'In „Als Mitglied ansehen“ nur lesen' })
  const body = await readValidatedBody(event, Body.parse)
  return runService(() => bingoManageMark(useDb(), idParam(event), viewerOf(auth), body))
})
