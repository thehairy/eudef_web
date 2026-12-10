import { giftRecipients } from '../../../lib/shop-gifts'

/** Wen man beschenken kann: wer den Shop nutzen darf und ein Credits-Konto hat */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  return { members: await giftRecipients(useDb(), auth.memberId) }
})
