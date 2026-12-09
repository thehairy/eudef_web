/**
 * 09 Tickets › Backlog: Patchnotes-Entwurf eines Releases gegen eine echte MySQL. Ohne DATABASE_URL übersprungen.
 * Erfundene Personen; PR-Nummern ab 910000, damit echte Einträge im Eingang nicht stören.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createDb, eq, inArray, like, schema as s } from '@eudef/db'
import { createChangelogDraft, loadChangelogEditor } from '../../server/lib/changelog.ts'
import { ServiceError } from '../../server/lib/member-admin.ts'
import { createTicket } from '../../server/lib/portal-wishes.ts'
import { createReleasePatchnotes, patchnotesTitle } from '../../server/lib/ticket-patchnotes.ts'
import { createRelease } from '../../server/lib/tickets.ts'

const url = process.env.DATABASE_URL

describe.skipIf(!url)('Patchnotes-Entwurf aus einem Release (MySQL)', () => {
  const { db, pool } = createDb({ url: url ?? '', connectionLimit: 4 })
  const tag = `pn${Date.now().toString(36)}`
  let actor = { id: 0, callsign: `${tag}-chef` }
  const N = 910000 + Math.floor(Math.random() * 80000)
  const wishes: number[] = []
  const releases: number[] = []

  const ticket = async (kind: 'bug' | 'wish' | 'feedback', title: string, releaseId: number, patch: boolean, extra: Partial<typeof s.portalWish.$inferInsert> = {}) => {
    const t = await createTicket(db, actor, { kind, title: `${tag} ${title}`, body: 'x', releaseId })
    wishes.push(t.id)
    // Feld direkt setzen: die Konfiguration der Testdatenbank muss das Feld nicht kennen
    await db.update(s.portalWish).set({ fields: patch ? { patchnotes: true } : {}, ...extra }).where(eq(s.portalWish.id, t.id))
    return t
  }

  beforeAll(async () => {
    const [res] = await db.insert(s.member).values({ callsign: actor.callsign, isSuperuser: true })
    actor = { id: res.insertId, callsign: actor.callsign }
  })

  afterAll(async () => {
    if (wishes.length) await db.delete(s.portalWish).where(inArray(s.portalWish.id, wishes))
    if (releases.length) await db.delete(s.portalRelease).where(inArray(s.portalRelease.id, releases))
    await db.delete(s.changelogPr).where(inArray(s.changelogPr.number, [N, N + 1, N + 2]))
    await db.delete(s.changelogEntry).where(like(s.changelogEntry.title, `%${tag}%`))
    await db.delete(s.auditLog).where(eq(s.auditLog.actorId, actor.id))
    await db.delete(s.member).where(eq(s.member.id, actor.id))
    await pool.end()
  })

  it('je markiertem Ticket ein Punkt: Art passend, Bereich = Komponente, Titel als Vorschlag, PRs übernommen', async () => {
    const rel = (await createRelease(db, actor, { name: `${tag} Deploy` })).id
    releases.push(rel)
    const bug = await ticket('bug', 'Slotliste springt', rel, true, { component: 'missions' })
    const wish = await ticket('wish', 'Dunkelmodus für die Karte', rel, true)
    await ticket('feedback', 'Lob für die Galerie', rel, false)
    await ticket('bug', 'Abgelehnter Fehler', rel, true, { status: 'declined' })
    // PRs: N im Eingang offen, N+1 steht schon in einer anderen Ausgabe (bleibt dort)
    const other = await createChangelogDraft(db, actor, new Date(), `${tag} andere Ausgabe`)
    await db.insert(s.changelogPr).values([
      { number: N, title: 'x', author: 'muster', url: 'https://example.test/1', mergedAt: new Date(), suggestion: 'x', type: 'fixed', area: 'Portal', visibility: 'all', status: 'open' },
      { number: N + 1, title: 'y', author: 'muster', url: 'https://example.test/2', mergedAt: new Date(), suggestion: 'y', type: 'new', area: 'Portal', visibility: 'all', status: 'taken', entryId: other.id },
    ])
    await db.insert(s.portalWishPull).values([{ wishId: bug.id, number: N }, { wishId: wish.id, number: N + 1 }, { wishId: wish.id, number: N + 2 }])

    const r = await createReleasePatchnotes(db, actor, rel)
    expect(r).toMatchObject({ items: 2, existing: false, link: `/portal/changelog/redaktion?id=${r.id}` })
    const entry = (await loadChangelogEditor(db)).drafts.find(e => e.id === r.id)!
    expect(entry.title).toBe(patchnotesTitle(`${tag} Deploy`))
    expect(entry.items).toEqual([
      expect.objectContaining({ type: 'fixed', area: 'Missionen & Slotting', text: `${tag} Slotliste springt`, visibility: 'all', prs: [N] }),
      expect.objectContaining({ type: 'new', area: 'Portal', text: `${tag} Dunkelmodus für die Karte`, prs: [N + 2] }),
    ])
    // N gilt im Eingang als übernommen, N+1 bleibt in der anderen Ausgabe
    const prs = await db.select().from(s.changelogPr).where(inArray(s.changelogPr.number, [N, N + 1]))
    expect(prs.find(p => p.number === N)).toMatchObject({ status: 'taken', entryId: r.id })
    expect(prs.find(p => p.number === N + 1)).toMatchObject({ status: 'taken', entryId: other.id })

    // Zweiter Klick: derselbe Entwurf
    expect(await createReleasePatchnotes(db, actor, rel)).toMatchObject({ id: r.id, existing: true })
  })

  it('ohne markierte Tickets: verständlicher Fehler; unbekanntes Release: 404', async () => {
    const rel = (await createRelease(db, actor, { name: `${tag} Leer` })).id
    releases.push(rel)
    await ticket('wish', 'Ohne Patchnotes', rel, false)
    const e = await createReleasePatchnotes(db, actor, rel).catch((x: unknown) => x)
    expect(e).toBeInstanceOf(ServiceError)
    expect((e as ServiceError).message).toContain('Für Patchnotes')
    const e404 = await createReleasePatchnotes(db, actor, 2_000_000_000).catch((x: unknown) => x)
    expect((e404 as ServiceError).status).toBe(404)
  })
})
