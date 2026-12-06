/**
 * Briefing-Textbausteine und Phasen-Vorlagen gegen eine echte MySQL. Ohne DATABASE_URL übersprungen. Erfundene Personen.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createDb, eq, inArray, schema as s } from '@eudef/db'
import { defaultBriefingTemplates } from '@eudef/domain'
import {
  BRIEFING_TEMPLATES_KEY, loadGlobalBriefingTemplates, loadOwnBriefingTemplates, resetGlobalBriefingTemplates, saveGlobalBriefingTemplates, saveOwnBriefingTemplates,
} from '../../server/lib/briefing-templates.ts'

const url = process.env.DATABASE_URL

describe.skipIf(!url)('Briefing-Vorlagen gegen MySQL', () => {
  const { db, pool } = createDb({ url: url ?? '', connectionLimit: 4 })
  const tag = `bt${Date.now().toString(36)}`
  const ids = { muster: 0, probe: 0 }
  let before: unknown = null

  beforeAll(async () => {
    for (const k of Object.keys(ids) as (keyof typeof ids)[]) ids[k] = (await db.insert(s.member).values({ callsign: `${tag}-${k}` }))[0].insertId
    const [row] = await db.select().from(s.setting).where(eq(s.setting.key, BRIEFING_TEMPLATES_KEY))
    before = row?.value ?? null
  })

  afterAll(async () => {
    await db.delete(s.setting).where(eq(s.setting.key, BRIEFING_TEMPLATES_KEY))
    if (before) await db.insert(s.setting).values({ key: BRIEFING_TEMPLATES_KEY, value: before })
    await db.delete(s.auditLog).where(inArray(s.auditLog.actorId, Object.values(ids)))
    await db.delete(s.member).where(inArray(s.member.id, Object.values(ids)))
    await pool.end()
  })

  it('Eigene Bausteine sieht nur, wer sie angelegt hat; leerer Satz löscht die Zeile', async () => {
    expect(await loadOwnBriefingTemplates(db, ids.muster)).toEqual({ blocks: [], phases: [] })
    await saveOwnBriefingTemplates(db, ids.muster, { blocks: [{ field: 'zivil', label: 'Markt', text: 'Markttag in [Ort].' }], phases: [{ name: 'Raid', phases: [{ name: 'Rein', trigger: '', text: '' }] }] })
    expect((await loadOwnBriefingTemplates(db, ids.muster)).blocks.map(b => b.label)).toEqual(['Markt'])
    expect(await loadOwnBriefingTemplates(db, ids.probe)).toEqual({ blocks: [], phases: [] })
    await saveOwnBriefingTemplates(db, ids.muster, { blocks: [], phases: [] })
    expect(await db.select().from(s.memberBriefingTemplate).where(eq(s.memberBriefingTemplate.memberId, ids.muster))).toEqual([])
  })

  it('Für alle: ohne Eintrag die Vorgaben, Speichern ersetzt sie, Zurücksetzen stellt sie wieder her', async () => {
    await db.delete(s.setting).where(eq(s.setting.key, BRIEFING_TEMPLATES_KEY))
    expect(await loadGlobalBriefingTemplates(db)).toEqual({ templates: defaultBriefingTemplates(), custom: false })
    const mine = { blocks: [{ field: 'feind' as const, label: `${tag} Söldner`, text: 'PMC in [Gruppen]stärke.' }], phases: [] }
    await saveGlobalBriefingTemplates(db, { id: ids.probe, callsign: `${tag}-probe` }, mine)
    expect(await loadGlobalBriefingTemplates(db)).toEqual({ templates: mine, custom: true })
    await resetGlobalBriefingTemplates(db, { id: ids.probe, callsign: `${tag}-probe` })
    expect((await loadGlobalBriefingTemplates(db)).custom).toBe(false)
  })
})
