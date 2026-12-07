/**
 * Brücke zwischen 07 Changelog und GitHub: „sobald live“, Eingang im Minutentakt und die gespeicherten Angaben je PR
 * (Umfang, neue Migrationen) für 07.1. Je PR sind das zwei Abfragen: mit NUXT_GITHUB_TOKEN (5.000 je Stunde) bis zu
 * 10 PRs je Takt, ohne Token gedrosselt 1 PR alle 10 Minuten (12 der 60 Abfragen je Stunde und IP), damit die
 * PR-Liste selbst nie am Limit scheitert.
 */
import { inArray, schema as s } from '@eudef/db'
import { publishDueChangelog, purgeChangelogImages, syncChangelogInbox } from './changelog.ts'
import { syncAllExtraRepos } from './github-changes.ts'
import { fetchPullInfo, type GithubConfig, loadPullList, type PullInfo, type PullList } from './github.ts'
import type { Db } from './people.ts'

/** So viele PRs je Takt nachschlagen (mit Token) */
export const INFO_BUDGET = 10
/** Ohne Token: alle so viele Minuten ein PR */
export const INFO_SLOW_EVERY_MIN = 10

/** Wie viele PRs dieser Takt nachschlagen darf */
export function infoBudget(cfg: GithubConfig, now: Date): number {
  if (cfg.token) return INFO_BUDGET
  return now.getUTCMinutes() % INFO_SLOW_EVERY_MIN === 0 ? 1 : 0
}

export function githubReady(cfg: GithubConfig): boolean {
  return /^[\w.-]+\/[\w.-]+$/.test(cfg.repo)
}

/** Sind alle PRs gemergt und ausgerollt? null = unbekannt */
export function allLiveIn(list: PullList | null) {
  return async (prs: number[]): Promise<boolean | null> => {
    if (!list || list.pendingCount === null) return null
    const byNumber = new Map(list.entries.map(e => [e.number, e]))
    return prs.every(n => byNumber.get(n)?.live === true)
  }
}

export async function loadPullInfos(db: Db, numbers: readonly number[]): Promise<Map<number, PullInfo>> {
  if (!numbers.length) return new Map()
  const rows = await db.select().from(s.githubPullInfo).where(inArray(s.githubPullInfo.number, [...numbers]))
  return new Map(rows.map(r => [r.number, { additions: r.additions, deletions: r.deletions, changedFiles: r.changedFiles, migrations: r.migrations }]))
}

/** Fehlende Angaben nachladen, neueste PRs zuerst; Fehler beenden nur diesen Durchgang */
export async function fillPullInfos(db: Db, cfg: GithubConfig, numbers: readonly number[], budget: number) {
  if (budget <= 0) return 0
  const have = await loadPullInfos(db, numbers)
  let n = 0
  for (const num of numbers) {
    if (have.has(num)) continue
    if (n >= budget) break
    const info = await fetchPullInfo(cfg, num)
    await db.insert(s.githubPullInfo).values({ number: num, ...info }).onDuplicateKeyUpdate({ set: { ...info } })
    n++
  }
  return n
}

/**
 * Takt: Eingang abgleichen (Portal-Repo und weitere Repos aus dem Entwicklerportal), Angaben nachladen,
 * Fälliges veröffentlichen, alte Bilder aufräumen. Jedes Repo fragt GitHub höchstens alle 10 Minuten (Zwischenspeicher).
 */
export async function runChangelogTick(db: Db, cfg: GithubConfig, siteUrl: string, now = new Date(), secretKey = '') {
  let list: PullList | null = null
  let inbox = 0
  let infos = 0
  if (githubReady(cfg)) {
    try {
      list = await loadPullList(cfg, now.getTime())
      inbox = await syncChangelogInbox(db, list.entries, now)
      infos = await fillPullInfos(db, cfg, list.entries.map(e => e.number), infoBudget(cfg, now))
    }
    catch (e) {
      console.warn(`[changelog:tick] GitHub: ${(e as Error).message}`)
    }
  }
  // Weitere Repos (Mods, Server-Skripte …): neue Änderungen in den Eingang, Live-Stand für „sobald live“
  try {
    inbox += (await syncAllExtraRepos(db, cfg, secretKey, now.getTime())).added
  }
  catch (e) {
    console.warn(`[changelog:tick] weitere Repos: ${(e as Error).message}`)
  }
  const published = await publishDueChangelog(db, { siteUrl, allLive: allLiveIn(list) }, now)
  const images = now.getUTCMinutes() % 30 === 0 ? await purgeChangelogImages(db, now) : 0
  return { inbox, infos, published, images }
}
