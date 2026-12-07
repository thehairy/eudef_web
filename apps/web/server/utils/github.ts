import type { H3Event } from 'h3'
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
