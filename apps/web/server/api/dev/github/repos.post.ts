import { githubRepoAction, RepoAction } from '../../../lib/github-repos'

/** 03 GitHub › Repositories: Repo anlegen, ändern, entfernen, prüfen; Thema des Portal-Repos (nur Superuser) */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  const body = await readValidatedBody(event, RepoAction.parse)
  return runService(() => githubRepoAction(useDb(), actorOf(auth), body, { base: githubConfig(event), secretKey: useSecretKey() }))
})
