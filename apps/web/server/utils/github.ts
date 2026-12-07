import type { H3Event } from 'h3'
import type { DeployConfig } from '../lib/deploy'
import { ownDeployToken } from '../lib/deploy-token'
import { type GithubConfig, GithubError } from '../lib/github'

/** GitHub-Einstellungen des Portal-Repos aus NUXT_GITHUB_* (Entwicklerportal › 03 GitHub, Changelog-Eingang) */
export function githubConfig(event?: H3Event): GithubConfig {
  const gh = useRuntimeConfig(event).github
  return {
    repo: String(gh.repo ?? ''),
    token: String(gh.token ?? ''),
    branch: String(gh.branch || 'main'),
    liveBranch: String(gh.liveBranch ?? ''),
    apiBase: String(gh.apiBase || 'https://api.github.com'),
  }
}

/** Entwicklerportal › 02 Deploy aus NUXT_DEPLOY_* */
export function deployConfig(event?: H3Event): DeployConfig {
  const d = useRuntimeConfig(event).deploy
  return {
    packageBranch: String(d.packageBranch || 'deploy-netcup'),
    workflow: String(d.workflow || 'deploy-netcup.yml'),
    token: String(d.token ?? ''),
    pleskUrl: /^https:\/\//.test(String(d.pleskUrl ?? '')) ? String(d.pleskUrl) : '',
  }
}

/** 02 Deploy für eine Person: mit ihrem eigenen Token, falls hinterlegt (geht vor NUXT_DEPLOY_TOKEN) */
export async function deployConfigFor(event: H3Event, memberId: number): Promise<DeployConfig> {
  const { token, info } = await ownDeployToken(useDb(), memberId, useSecretKey())
  return { ...deployConfig(event), own: token ? { token, login: info.login } : undefined }
}

/** Fachliche GitHub-Fehler als HTTP-Antwort mit lesbarer Meldung */
export async function runGithub<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn()
  }
  catch (e) {
    if (e instanceof GithubError) throw createError({ statusCode: e.status, message: e.message, data: { message: e.message } })
    throw e
  }
}
