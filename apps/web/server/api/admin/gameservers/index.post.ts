import { GameServerInput, saveGameserver } from '../../../lib/gameservers'

/** Server anlegen (id null) oder ändern */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'gameserver.manage')
  const body = await readValidatedBody(event, GameServerInput.parse)
  const row = await runService(() => saveGameserver(useDb(), actorOf(auth), body))
  return { id: row.id }
})
