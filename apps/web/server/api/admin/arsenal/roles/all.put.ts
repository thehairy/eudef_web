import { ARSENAL_ROLE_LIST_MAX } from '@eudef/domain'
import { z } from 'zod'
import { saveArsenalRolesAll } from '../../../../lib/arsenal-roles'

const List = z.array(z.string().trim().min(1).max(64)).max(ARSENAL_ROLE_LIST_MAX)
const Body = z.object({ weapons: List, items: List, arsenals: List })

/** „Für alle Rollen“: Klassen und Arsenale, die jede Rolle zusätzlich bekommt */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'arsenal.edit')
  const body = await readValidatedBody(event, Body.parse)
  return runService(async () => saveArsenalRolesAll(useDb(), actorOf(auth), body))
})
