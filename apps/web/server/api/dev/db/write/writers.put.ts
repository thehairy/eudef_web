import { DbWritersInput, saveWriters } from '../../../../lib/db-write'

/** 06 Datenbank › Schreiben: Freigabeliste ändern (wer drauf steht; ist sie leer, jeder Superuser) */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  const body = await readValidatedBody(event, b => DbWritersInput.parse(b))
  return runService(() => saveWriters(useDb(), actorOf(auth), body))
})
