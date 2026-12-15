import { z } from 'zod'
import { asc, schema as s } from '@eudef/db'
import { creditAccounts, loadCreditsSettings, minRankKey } from '../../../lib/credits'
import { loadRanks } from '../../../lib/people'

const Query = z.object({ q: z.string().max(64).optional() })

/** Adminpanel › Shop › Credits: Einstellungen, Ränge, Rollen und Konten (nur Superuser) */
export default defineEventHandler(async (event) => {
  await requireSuperuser(event)
  const q = await getValidatedQuery(event, Query.parse)
  const db = useDb()
  const [settings, ranks, roles, accounts] = await Promise.all([
    loadCreditsSettings(db),
    loadRanks(db),
    db.select({ id: s.role.id, name: s.role.name }).from(s.role).orderBy(asc(s.role.name)),
    creditAccounts(db, q),
  ])
  const minKey = await minRankKey(db, settings)
  const min = ranks.list.find(r => r.key === minKey)
  return {
    settings,
    minRank: min ? { id: min.id, name: min.name } : null,
    ranks: ranks.list.map(r => ({ id: r.id, name: r.name, track: r.trackName, key: r.key })),
    roles,
    accounts,
  }
})
