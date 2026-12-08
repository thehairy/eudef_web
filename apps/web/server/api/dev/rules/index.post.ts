import type { CalcRuleKey } from '@eudef/domain'
import { CalcRuleSwitch, switchCalcRule } from '../../../lib/calc-rules-page'

/** Entwicklerportal › 10 Rechenregeln: Version einer Rechenregel umschalten (nur Superuser, wirkt sofort für alle) */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  const body = await readValidatedBody(event, b => CalcRuleSwitch.parse(b))
  return runService(() => switchCalcRule(useDb(), actorOf(auth), body.key as CalcRuleKey, body.version))
})
