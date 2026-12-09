import { z } from 'zod'
import { addCatalogEntry, removeCatalogEntry, renameCatalogEntry, setDefaultRadio, updateMapBiome } from '../../../lib/mission-admin'
import { updateRadioDevice } from '../../../lib/radio'

const Kind = z.enum(['map', 'loadout', 'dlc', 'radio'])
const MHz = z.number().min(0).max(99999).nullable()
const Body = z.discriminatedUnion('op', [
  z.object({ op: z.literal('add'), kind: Kind, name: z.string().max(128), biome: z.string().max(16).nullable().optional() }),
  z.object({ op: z.literal('remove'), kind: Kind, id: z.number().int().positive() }),
  z.object({ op: z.literal('rename'), kind: Kind, id: z.number().int().positive(), name: z.string().max(128) }),
  z.object({ op: z.literal('biome'), id: z.number().int().positive(), biome: z.string().max(16) }),
  z.object({ op: z.literal('defaultRadio'), id: z.number().int().positive() }),
  z.object({
    op: z.literal('radioDevice'),
    id: z.number().int().positive(),
    reach: z.enum(['kurz', 'lang']),
    tuning: z.enum(['mhz', 'kanal', 'preset']),
    bandMin: MHz,
    bandMax: MHz,
    recMin: MHz,
    recMax: MHz,
    blocks: z.number().int().min(1).max(999).nullable(),
    channels: z.number().int().min(1).max(999).nullable(),
    // Fehlen Raster und Bezeichnungen (ältere Clients), bleiben die gespeicherten Werte
    stepKhz: z.number().int().min(1).max(1000).nullable().optional(),
    channelLabel: z.string().max(16).nullable().optional(),
    freeLabel: z.string().max(16).nullable().optional(),
  }),
])

/** 06.3 Katalog ändern */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'catalog.edit')
  const body = await readValidatedBody(event, Body.parse)
  const db = useDb()
  const actor = actorOf(auth)
  return (await runService(async () => {
    switch (body.op) {
      case 'add': return addCatalogEntry(db, actor, body.kind, body.name, body.biome)
      case 'rename': return renameCatalogEntry(db, actor, body.kind, body.id, body.name)
      case 'remove': return removeCatalogEntry(db, actor, body.kind, body.id)
      case 'biome': return updateMapBiome(db, actor, body.id, body.biome)
      case 'defaultRadio': return setDefaultRadio(db, actor, body.id)
      case 'radioDevice': return updateRadioDevice(db, actor, body.id, body)
    }
  })) ?? { ok: true }
})
