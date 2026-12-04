import { z } from 'zod'
import { setGrant, setSuperuser } from '../../lib/rights'

const Target = z.union([
  z.object({ career: z.number().int().positive() }).strict(),
  z.object({ post: z.number().int().positive() }).strict(),
  z.object({ member: z.number().int().positive() }).strict(),
])

const Body = z.discriminatedUnion('type', [
  z.object({ type: z.literal('grant'), permission: z.string().max(64), target: Target, on: z.boolean() }),
  z.object({ type: z.literal('superuser'), memberId: z.number().int().positive(), on: z.boolean() }),
])

/** 06 Rechte ändern: Funktion vergeben/entziehen, Superuser hinzufügen/entfernen (AD-01, AD-02) */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  const body = await readValidatedBody(event, Body.parse)
  const db = useDb()
  await runService(() => body.type === 'grant'
    ? setGrant(db, actorOf(auth), body)
    : setSuperuser(db, actorOf(auth), body.memberId, body.on))
  return { ok: true }
})
