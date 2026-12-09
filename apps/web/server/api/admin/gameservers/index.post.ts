import { GameServerInput, saveGameserver } from '../../../lib/gameservers'

/** Server anlegen (id null) oder ändern – nur Superuser */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  const body = await readValidatedBody(event, GameServerInput.parse)
  const row = await runService(() => saveGameserver(useDb(), actorOf(auth), body))
  return { id: row.id }
})
