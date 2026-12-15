import { ARSENAL_ROLE_LIST_MAX, ARSENAL_ROLE_NOTE_MAX } from '@eudef/domain'
import { z } from 'zod'
import { saveArsenalRole } from '../../../../lib/arsenal-roles'

const Name = z.string().trim().min(1).max(64)
const Body = z.object({
  weapons: z.array(Name).max(ARSENAL_ROLE_LIST_MAX),
  items: z.array(Name).max(ARSENAL_ROLE_LIST_MAX),
  same: z.number().int().positive().nullable(),
  note: z.string().max(ARSENAL_ROLE_NOTE_MAX).default(''),
})

/** Waffen- und Itemklassen einer Rolle, „Gleich wie“ und Hinweis für Spieler */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'arsenal.edit')
  const body = await readValidatedBody(event, Body.parse)
  return runService(async () => saveArsenalRole(useDb(), actorOf(auth), idParam(event), body))
})
