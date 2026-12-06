import { z } from 'zod'
import { PERMISSION_DESCRIPTION_MAX, PERMISSION_NAME_MAX, setGrant, setPermissionText, setSuperuser } from '../../lib/rights'

const Target = z.union([
  z.object({ career: z.number().int().positive() }).strict(),
  z.object({ post: z.number().int().positive() }).strict(),
  z.object({ member: z.number().int().positive() }).strict(),
])

const Body = z.discriminatedUnion('type', [
  z.object({ type: z.literal('grant'), permission: z.string().max(64), target: Target, on: z.boolean() }),
  z.object({ type: z.literal('grantMany'), permissions: z.array(z.string().max(64)).min(1).max(100), target: Target, on: z.boolean() }),
  z.object({ type: z.literal('superuser'), memberId: z.number().int().positive(), on: z.boolean() }),
  z.object({ type: z.literal('text'), permission: z.string().max(64), name: z.string().max(PERMISSION_NAME_MAX + 64), description: z.string().max(PERMISSION_DESCRIPTION_MAX + 64) }),
])

/** 06 Rechte ändern: Funktion vergeben/entziehen, Superuser hinzufügen/entfernen, Texte einer Funktion (AD-01, AD-02) */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  const body = await readValidatedBody(event, Body.parse)
  const db = useDb()
  const actor = actorOf(auth)
  await runService(async () => {
    switch (body.type) {
      case 'grant': return setGrant(db, actor, body)
      // „Alle“/„Keine“ eines Bereichs: nacheinander, jede Änderung mit eigenem Protokolleintrag
      case 'grantMany':
        for (const permission of new Set(body.permissions)) await setGrant(db, actor, { permission, target: body.target, on: body.on })
        return
      case 'superuser': return setSuperuser(db, actor, body.memberId, body.on)
      case 'text': return setPermissionText(db, actor, body)
    }
  })
  return { ok: true }
})
