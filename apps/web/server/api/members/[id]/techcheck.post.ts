import { TECHCHECK_CHECKS, TECHCHECK_EXPERIENCE, TECHCHECK_MODS, TECHCHECK_RESULTS } from '@eudef/domain'
import { z } from 'zod'
import { recordTechcheck } from '../../../lib/member-admin'

const triState = z.boolean().nullable().optional().default(null)
const keys = <T extends readonly { key: string }[]>(list: T) => Object.fromEntries(list.map(x => [x.key, triState])) as Record<T[number]['key'], typeof triState>

const Body = z.object({
  day: z.iso.date(),
  birthYear: z.number().int().nullable().default(null),
  foundVia: z.string().trim().max(200).default(''),
  experience: z.enum(TECHCHECK_EXPERIENCE).nullable().default(null),
  armaHours: z.number().nullable().default(null),
  mods: z.object(keys(TECHCHECK_MODS)).default({ ace: null, kat: null, acre: null }),
  checks: z.object(keys(TECHCHECK_CHECKS)).default({ teamspeak: null, microphone: null, radio: null, modset: null, server: null }),
  dlcs: z.array(z.string().trim().min(1).max(64)).max(30).default([]),
  previousUnits: z.string().trim().max(300).default(''),
  remark: z.string().trim().max(2000).default(''),
  result: z.enum(TECHCHECK_RESULTS.map(r => r.key) as [string, ...string[]]).nullable().default(null),
  completeStep: z.boolean().default(false),
  takeRecruiter: z.boolean().default(false),
})

/** Techcheck mit einem Anwärter als interne Notiz speichern; optional Aufnahme-Punkt abhaken und „Geworben von“ setzen */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'person.notes')
  const { completeStep, takeRecruiter, ...input } = await readValidatedBody(event, Body.parse)
  return runService(() => recordTechcheck(useDb(), actorOf(auth), idParam(event), input as Parameters<typeof recordTechcheck>[3], {
    completeStep, takeRecruiter, canOnboard: auth.permissions.includes('member.onboard'),
  }))
})
