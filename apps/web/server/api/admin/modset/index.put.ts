import { z } from 'zod'
import { saveModset } from '../../../lib/modset'

const Id = z.string().max(32)
const Mod = z.object({ name: z.string().max(255), workshopId: Id })
const Body = z.object({
  baseVersion: z.string().max(32),
  version: z.string().max(32),
  coreName: z.string().max(128),
  additionalName: z.string().max(128),
  core: z.array(Mod.extend({ featured: z.boolean().default(false) })).max(500),
  dlcs: z.array(z.object({ name: z.string().max(255), appId: Id, compatId: Id, compatName: z.string().max(255) })).max(50),
  groups: z.array(z.object({
    name: z.string().max(128),
    exactlyOne: z.boolean(),
    options: z.array(z.object({ name: z.string().max(255), workshopId: Id, description: z.string().max(2000), warning: z.string().max(1000).default(''), defaultOn: z.boolean().default(false), featured: z.boolean().default(false), deps: z.array(Mod).max(30) })).max(100),
  })).max(50),
})

/** 05.1 Modset speichern (LX-10, LX-13) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'modset.edit')
  const body = await readValidatedBody(event, Body.parse)
  return runService(() => saveModset(useDb(), actorOf(auth), body))
})
