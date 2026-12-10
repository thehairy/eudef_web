import { z } from 'zod'
import { saveTags } from '../../../lib/shop'

const Body = z.object({
  tags: z.array(z.object({ id: z.number().int().positive().nullable(), name: z.string().max(48) })).max(100),
  removed: z.array(z.number().int().positive()).max(100),
})

/** Tags anlegen, umbenennen, sortieren, löschen (Recht „Katalog verwalten“) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'shop.catalog')
  const body = await readValidatedBody(event, Body.parse)
  return runService(() => saveTags(useDb(), actorOf(auth), body))
})
