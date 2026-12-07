import { loadErrorGroup } from '../../../lib/errors-log'

/** Entwicklerportal › 05 Fehlerprotokoll (nur Superuser): eine Fehlergruppe für den Drawer (ohne Namen, nur Anzahl Personen) */
export default defineEventHandler(async (event) => {
  await requireSuperuser(event)
  return runService(() => loadErrorGroup(useDb(), idParam(event)))
})
