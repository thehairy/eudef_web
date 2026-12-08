import { flagAction, FlagAction } from '../../../lib/feature-flags'

/** Entwicklerportal › 07 Feature-Schalter: Stufe umstellen, Tester hinzufügen oder entfernen (nur Superuser, wirkt sofort) */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  const body = await readValidatedBody(event, b => FlagAction.parse(b))
  return runService(() => flagAction(useDb(), actorOf(auth), body))
})
