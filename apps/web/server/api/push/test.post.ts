import { sendTestPush } from '../../lib/push'

/** Test-Push an alle eigenen Geräte */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  return runService(() => sendTestPush(useDb(), auth.memberId, { secretKey: useSecretKey(), siteUrl: String(useRuntimeConfig().public.siteUrl ?? '') }))
})
