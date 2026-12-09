import { RuleBody } from '../../../../lib/credit-rule-body'
import { saveCreditRule } from '../../../../lib/credit-rules'

/** Meilenstein-Regel ändern; geänderte Bedingungen beginnen bei der aktuellen Stufe neu (nur Superuser) */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  const body = await readValidatedBody(event, RuleBody.parse)
  return runService(() => saveCreditRule(useDb(), actorOf(auth), idParam(event), body))
})
