/**
 * Modset lesen und schreiben (05.1). Gemeinsam für Website und Import. Die Form entspricht `ModsetContent` aus @eudef/domain.
 */
import { asc, eq } from 'drizzle-orm'
import type { Database } from './client.ts'
import * as s from './schema/index.ts'

type Tx = Parameters<Parameters<Database['transaction']>[0]>[0]
type Db = Database | Tx

export interface StoredModset {
  version: string
  coreName: string
  additionalName: string
  core: { name: string, workshopId: string }[]
  dlcs: { name: string, appId: string, compatId: string, compatName: string }[]
  groups: {
    name: string
    exactlyOne: boolean
    options: { name: string, workshopId: string, description: string, deps: { name: string, workshopId: string }[] }[]
  }[]
}

export interface StoredModsetMeta {
  updatedOn: string | null
  updatedById: number | null
  updatedBy: string | null
}

/** Das Modset oder null, solange keines angelegt ist */
export async function loadStoredModset(db: Db): Promise<(StoredModset & StoredModsetMeta) | null> {
  const [head] = await db.select({ m: s.modset, by: s.member.callsign }).from(s.modset)
    .leftJoin(s.member, eq(s.member.id, s.modset.updatedById)).orderBy(asc(s.modset.id)).limit(1)
  if (!head) return null
  const items = await db.select().from(s.modsetItem).orderBy(asc(s.modsetItem.sort), asc(s.modsetItem.id))
  const groups = await db.select().from(s.modsetGroup).orderBy(asc(s.modsetGroup.sort), asc(s.modsetGroup.id))
  const options = await db.select().from(s.modsetOption).orderBy(asc(s.modsetOption.sort), asc(s.modsetOption.id))
  return {
    version: head.m.version,
    coreName: head.m.coreName,
    additionalName: head.m.additionalName,
    core: items.filter(i => i.kind === 'core').map(i => ({ name: i.name, workshopId: i.workshopId ?? '' })),
    dlcs: items.filter(i => i.kind === 'dlc').map(i => ({ name: i.name, appId: i.steamAppId ?? '', compatId: i.workshopId ?? '', compatName: i.compatName ?? '' })),
    groups: groups.map(g => ({
      name: g.name,
      exactlyOne: g.exactlyOne,
      options: options.filter(o => o.groupId === g.id).map(o => ({
        name: o.name,
        workshopId: o.workshopId ?? '',
        description: o.description ?? '',
        deps: (o.dependencies ?? []).map(d => ({ name: d.name, workshopId: d.workshopId })),
      })),
    })),
    updatedOn: head.m.updatedOn,
    updatedById: head.m.updatedById,
    updatedBy: head.by ?? null,
  }
}

/** Ersetzt das Modset vollständig; in einer Transaktion aufrufen */
export async function saveStoredModset(tx: Tx, m: StoredModset, meta: { updatedOn: string | null, updatedById: number | null }) {
  await tx.delete(s.modsetOption)
  await tx.delete(s.modsetGroup)
  await tx.delete(s.modsetItem)
  await tx.delete(s.modset)
  await tx.insert(s.modset).values({ version: m.version, coreName: m.coreName, additionalName: m.additionalName, updatedOn: meta.updatedOn, updatedById: meta.updatedById })
  const items = [
    ...m.core.map((c, i) => ({ kind: 'core' as const, name: c.name, workshopId: c.workshopId, sort: i })),
    ...m.dlcs.map((d, i) => ({ kind: 'dlc' as const, name: d.name, steamAppId: d.appId, workshopId: d.compatId || null, compatName: d.compatName || null, sort: i })),
  ]
  if (items.length) await tx.insert(s.modsetItem).values(items)
  for (const [gi, g] of m.groups.entries()) {
    const [res] = await tx.insert(s.modsetGroup).values({ name: g.name, exactlyOne: g.exactlyOne, sort: gi })
    if (g.options.length) {
      await tx.insert(s.modsetOption).values(g.options.map((o, oi) => ({
        groupId: res.insertId,
        name: o.name,
        workshopId: o.workshopId || null,
        description: o.description || null,
        dependencies: o.deps.map(x => ({ name: x.name, workshopId: x.workshopId })),
        sort: oi,
      })))
    }
  }
}
