import { type JobContext, jobHealthOf, loadJobStates } from '../lib/jobs'

/** Start dieses Prozesses: Solange ein Job noch nie erfolgreich war, zählt die Überfälligkeit ab hier. */
const startedAt = new Date()

export async function useJobContext(): Promise<JobContext> {
  return { db: useDb(), discord: await useDiscordRuntime(), siteUrl: String(useRuntimeConfig().public.siteUrl ?? ''), teamspeak: useTsEnv(), github: githubConfig(), secretKey: useSecretKey(), status: useStatusEnv(), skilltree: useSkilltreeEnv(), arma: useArmaEnv() }
}

/** Stand aller Jobs für /api/health, aus der Datenbank (gilt für alle Prozesse) */
export async function jobHealth(now = new Date()) {
  return jobHealthOf(await loadJobStates(useDb()), now, startedAt)
}

export function uptimeSeconds(now = new Date()): number {
  return Math.round((now.getTime() - startedAt.getTime()) / 1000)
}
