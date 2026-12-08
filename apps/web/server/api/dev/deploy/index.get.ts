import { loadDeployState } from '../../../lib/deploy'

/** Entwicklerportal › 02 Deploy (nur Superuser): Weg ins Live-Portal; ?refresh=1 fragt GitHub sofort neu (höchstens alle 30 s) */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  const force = getQuery(event).refresh === '1'
  const d = await deployConfigFor(event, auth.memberId)
  return runGithub(() => runService(() => loadDeployState(useDb(), githubConfig(event), d, Date.now(), force)))
})
