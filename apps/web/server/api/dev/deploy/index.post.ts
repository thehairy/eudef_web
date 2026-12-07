import { deployAction, DeployAction } from '../../../lib/deploy'

/** Entwicklerportal › 02 Deploy: Deploy-PR anlegen oder per Merge-Commit mergen (nur Superuser, nur auf Knopfdruck) */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  const body = await readValidatedBody(event, b => DeployAction.parse(b))
  return runGithub(() => runService(() => deployAction(useDb(), actorOf(auth), githubConfig(event), deployConfig(event), body)))
})
