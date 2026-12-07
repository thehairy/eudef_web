import { myBingo } from '../../lib/bingo'

/** Konto-Karte „Missions-Bingo“: mitspielen, Benachrichtigung, Felder über mich */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  return myBingo(useDb(), auth.memberId)
})
