import { loadDeployState } from '../../../lib/deploy'

/** Entwicklerportal › 02 Deploy (nur Superuser): Weg ins Live-Portal; ?refresh=1 fragt GitHub sofort neu (höchstens alle 30 s) */
export default defineEventHandler(async (event) => {
  await requireSuperuser(event)
  const force = getQuery(event).refresh === '1'
  return runGithub(() => runService(() => loadDeployState(useDb(), githubConfig(event), deployConfig(event), Date.now(), force)))
})
