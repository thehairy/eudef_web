import { portalOnline } from '../../lib/presence'

/** 01 Dashboard „Im Portal“: wer gerade online (grün) oder abwesend (gelb) ist */
export default defineEventHandler(async (event) => {
  await requireMember(event)
  setHeader(event, 'cache-control', 'no-store')
  return { members: await portalOnline(useDb()) }
})
