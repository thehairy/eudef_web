import { z } from 'zod'
import { listCtx } from '../../../lib/arsenal-lists'
import { importScriptTables, SCRIPT_IMPORT_MAX } from '../../../lib/arsenal-script-import'

const Name = z.string().trim().min(1).max(64)
const Row = z.object({
  group: Name,
  name: z.string().trim().min(1).max(255),
  beschreibung: z.string().max(2000).nullable().optional(),
  stufe: z.number().int().min(0).max(7).optional(),
  zuordnung: z.array(Name).max(200).optional(),
})
const Rows = z.array(Row).max(SCRIPT_IMPORT_MAX).optional()
const Body = z.object({
  mode: z.enum(['add', 'replace']),
  backup: z.boolean().optional(),
  confirm: z.string().max(20).optional(),
  weapons: Rows,
  items: Rows,
  loadouts: Rows,
  arsenals: z.array(Name).max(200).optional(),
}).superRefine((b, ctx) => {
  if (b.mode !== 'replace') return
  if (b.backup !== true) ctx.addIssue({ code: 'custom', path: ['backup'], message: 'Bitte zuerst die Arma-DB in Plesk sichern und das bestätigen.' })
  if (b.confirm?.trim() !== 'IMPORTIEREN') ctx.addIssue({ code: 'custom', path: ['confirm'], message: 'Zur Bestätigung IMPORTIEREN eintippen.' })
})

/** Neue Struktur: Import aus dem Arsenal-Script (nur Superuser), je Tabelle ergänzen oder ersetzen */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  const body = await readValidatedBody(event, Body.parse)
  return runService(async () => {
    const ctx = await listCtx(useDb(), useArmaEnv(), { id: auth.memberId, isSuperuser: true })
    return importScriptTables(useDb(), ctx, actorOf(auth), body)
  })
})
