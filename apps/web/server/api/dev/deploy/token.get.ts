import { ownDeployToken } from '../../../lib/deploy-token'

/** 02 Deploy: Stand des eigenen GitHub-Tokens (nie das Token selbst, nur das GitHub-Konto) */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  return (await ownDeployToken(useDb(), auth.memberId, useSecretKey())).info
})
