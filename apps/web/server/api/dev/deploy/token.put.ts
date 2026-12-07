import { DeployTokenInput, saveOwnDeployToken } from '../../../lib/deploy-token'

/** 02 Deploy: eigenes GitHub-Token hinterlegen; GitHub muss es kennen, gespeichert wird es verschlüsselt */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  const body = await readValidatedBody(event, b => DeployTokenInput.parse(b))
  return runGithub(() => runService(() => saveOwnDeployToken(useDb(), actorOf(auth), githubConfig(event), useSecretKey(), body)))
})
