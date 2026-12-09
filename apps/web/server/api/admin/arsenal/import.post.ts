import { ARSENAL_CLASS_KEYS, ARSENAL_CLASSES } from '@eudef/domain'
import { z } from 'zod'
import { importArsenal } from '../../../lib/arsenal-tables'
import { requirePool } from '../../../lib/arsenal-admin'

const Key = z.enum(ARSENAL_CLASS_KEYS)
const Body = z.object({
  backup: z.literal(true, { error: 'Bitte zuerst die Arma-DB in Plesk sichern und das bestätigen.' }),
  confirm: z.literal('IMPORTIEREN', { error: 'Zur Bestätigung IMPORTIEREN eintippen.' }),
  classes: z.array(Key).min(1).max(ARSENAL_CLASSES.length),
  entries: z.array(z.object({ key: Key, stage: z.number().int().min(0).max(7), klassenname: z.string().trim().min(1).max(255) })).max(20_000),
})

/** Import aus dem Arsenal-Script (nur Superuser): gewählte Waffenklassen leeren und neu füllen */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  const body = await readValidatedBody(event, Body.parse)
  return runService(async () => importArsenal(useDb(), await requirePool(useDb(), useArmaEnv()), actorOf(auth), body))
})
