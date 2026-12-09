/**
 * 07 Changelog (Ausgaben, Eingang aus GitHub, Veröffentlichen) gegen eine echte MySQL. Ohne DATABASE_URL übersprungen.
 * PR-Nummern ab 900000, damit echte Einträge im Eingang nicht stören.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { and, createDb, eq, inArray, like, schema as s } from '@eudef/db'
import {
  changelogInboxAction, changelogViewerOf, createChangelogDraft, deleteChangelogEntry, ensureInboxPull, loadChangelogEditor,
  loadChangelogImage, loadPublishedChangelog, markChangelogSeen, loadChangelogSeen, publishChangelogEntry, publishDueChangelog,
  saveChangelogEntry, syncChangelogInbox, unpublishChangelogEntry, uploadChangelogImage,
} from '../../server/lib/changelog.ts'
import { allLiveIn } from '../../server/lib/changelog-github.ts'
import { type DevChange, ensureExtraChange, syncExtraChanges } from '../../server/lib/github-changes.ts'
import { extraRepoConfig, type ExtraRepo } from '../../server/lib/github-repos.ts'
import type { PullEntry, PullList } from '../../server/lib/github.ts'
import { ServiceError } from '../../server/lib/member-admin.ts'

const url = process.env.DATABASE_URL
// 1×1-PNG
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='

describe.skipIf(!url)('Changelog gegen MySQL', () => {
  const { db, pool } = createDb({ url: url ?? '', connectionLimit: 4 })
  const tag = `cl${Date.now().toString(36)}`
  let actor = { id: 0, callsign: `${tag}-red` }
  const N = 900000 + Math.floor(Math.random() * 90000)
  const pull = (n: number, title: string, mergedAt: string, body: PullEntry['body'] = [], live: boolean | null = true): PullEntry => ({
    number: n, title, url: `https://example.test/pull/${n}`, author: 'muster', mergedAt, body, live,
  })
  const noGithub = { siteUrl: 'https://portal.example', allLive: async () => null }
  const expectError = async (p: Promise<unknown>, status: number, text: string) => {
    const e = await p.then(() => null, (err: unknown) => err)
    expect(e).toBeInstanceOf(ServiceError)
    expect((e as ServiceError).status).toBe(status)
    expect((e as ServiceError).message).toContain(text)
  }
  const mine = async () => (await loadChangelogEditor(db))

  beforeAll(async () => {
    const [res] = await db.insert(s.member).values({ callsign: actor.callsign, kind: 'person' })
    actor = { id: res.insertId, callsign: actor.callsign }
  })

  afterAll(async () => {
    await db.delete(s.githubRepo).where(like(s.githubRepo.repo, `muster/${tag}%`))
    await db.delete(s.changelogPr).where(inArray(s.changelogPr.number, [N, N + 1, N + 2, N + 3]))
    await db.delete(s.changelogEntry).where(like(s.changelogEntry.title, `${tag}%`))
    await db.delete(s.notification).where(like(s.notification.title, `Changelog: ${tag}%`))
    await db.delete(s.upload).where(and(eq(s.upload.kind, 'changelog'), eq(s.upload.uploadedById, actor.id)))
    await db.delete(s.changelogSeen).where(eq(s.changelogSeen.memberId, actor.id))
    await db.delete(s.auditLog).where(eq(s.auditLog.actorId, actor.id))
    await db.delete(s.member).where(eq(s.member.id, actor.id))
    await pool.end()
  })

  it('Entwurf speichern, veröffentlichen mit Ausgabe-Nummer, Sichtbarkeit je Punkt, Glocke', async () => {
    const { id } = await createChangelogDraft(db, actor, new Date('2031-05-04T10:00:00Z'))
    await expectError(publishChangelogEntry(db, actor, id, { mode: 'now', channels: { bell: true, discord: false, important: false } }, noGithub), 400, 'keinen Punkt')
    const { key } = await uploadChangelogImage(db, actor, PNG)
    expect(await loadChangelogImage(db, key)).toMatchObject({ mime: 'image/png' })
    await saveChangelogEntry(db, actor, id, {
      title: `${tag} Erste Ausgabe`,
      summary: 'Kurz gesagt.',
      coverImage: key,
      items: [
        { type: 'fixed', area: 'Missionen', text: 'Briefing **geht** wieder', visibility: 'all', prs: [], image: null },
        { type: 'new', area: 'Adminpanel', text: 'Nur Verwaltung', visibility: 'admin', prs: [], image: key },
        { type: 'new', area: 'Portal', text: 'Nur Superuser', visibility: 'superuser', prs: [], image: null },
      ],
    })
    await expectError(saveChangelogEntry(db, actor, id, { title: `${tag} X`, items: [], coverImage: 'b'.repeat(32) }), 400, 'Bild fehlt')

    const at = new Date('2031-05-04T18:00:00Z')
    const r = await publishChangelogEntry(db, actor, id, { mode: 'now', channels: { bell: true, discord: true, important: false } }, noGithub, at)
    expect(r.status).toBe('published')
    const [row] = await db.select().from(s.changelogEntry).where(eq(s.changelogEntry.id, id))
    expect(row).toMatchObject({ status: 'published', date: '2031-05-04', edition: expect.stringMatching(/^2031\.05-\d+$/) })
    const [note] = await db.select().from(s.notification).where(eq(s.notification.dedupeKey, `changelog:${id}`))
    expect(note).toMatchObject({ title: `Changelog: ${tag} Erste Ausgabe`, body: 'Kurz gesagt.', link: `/portal/changelog#ausgabe-${id}`, requiresAck: false })

    const forMember = (await loadPublishedChangelog(db, { admin: false, superuser: false })).find(e => e.id === id)!
    expect(forMember.items.map(i => i.text)).toEqual(['Briefing **geht** wieder'])
    const forAdmin = (await loadPublishedChangelog(db, { admin: true, superuser: false })).find(e => e.id === id)!
    // nach Art sortiert: Neu vor Behoben
    expect(forAdmin.items.map(i => i.text)).toEqual(['Nur Verwaltung', 'Briefing **geht** wieder'])
    expect((await loadPublishedChangelog(db, { admin: false, superuser: true })).find(e => e.id === id)!.items).toHaveLength(3)
    expect(changelogViewerOf([], false)).toEqual({ admin: false, superuser: false })
    expect(changelogViewerOf(['org.edit'], false).admin).toBe(true)

    await expectError(publishChangelogEntry(db, actor, id, { mode: 'now', channels: { bell: false, discord: false, important: false } }, noGithub), 409, 'schon veröffentlicht')
    await unpublishChangelogEntry(db, actor, id)
    expect((await loadPublishedChangelog(db, { admin: true, superuser: true })).some(e => e.id === id)).toBe(false)
  })

  it('Geplant: der Takt veröffentlicht zum Zeitpunkt', async () => {
    const now = new Date('2031-06-01T08:00:00Z')
    const { id } = await createChangelogDraft(db, actor, now, `${tag} Geplant`)
    await saveChangelogEntry(db, actor, id, { title: `${tag} Geplant`, items: [{ type: 'new', area: 'Portal', text: 'Später', visibility: 'all', prs: [], image: null }] })
    await expectError(publishChangelogEntry(db, actor, id, { mode: 'scheduled', publishAt: '2031-05-01T08:00:00Z', channels: { bell: false, discord: false, important: false } }, noGithub, now), 400, 'Vergangenheit')
    const r = await publishChangelogEntry(db, actor, id, { mode: 'scheduled', publishAt: '2031-06-02T17:00:00Z', channels: { bell: false, discord: false, important: false } }, noGithub, now)
    expect(r.status).toBe('scheduled')
    await publishDueChangelog(db, noGithub, new Date('2031-06-02T16:59:00Z'))
    expect((await mine()).drafts.find(e => e.id === id)?.status).toBe('scheduled')
    await publishDueChangelog(db, noGithub, new Date('2031-06-02T17:00:30Z'))
    expect((await mine()).published.find(e => e.id === id)).toMatchObject({ status: 'published', date: '2031-06-02' })
  })

  it('Eingang: Vorschlag aus „Für Mitglieder“, übernehmen, zusammenfassen, intern, zurück; „sobald live“', async () => {
    const now = new Date()
    await db.insert(s.setting).values({ key: 'changelog.inboxSince', value: '2000-01-01T00:00:00.000Z' }).onDuplicateKeyUpdate({ set: { key: 'changelog.inboxSince' } })
    const pulls = [
      pull(N, `Missionen: Statusleiste ${tag}`, now.toISOString(), [{ kind: 'h', text: 'Für Mitglieder' }, { kind: 'p', text: 'Art: Verbessert' }, { kind: 'p', text: 'Oben steht jetzt eine Statusleiste.' }], false),
      pull(N + 1, `${tag} Fix: Kachel`, now.toISOString()),
      pull(N + 2, `${tag} Tests aufgeräumt`, now.toISOString(), [{ kind: 'h', text: 'Für Mitglieder' }, { kind: 'p', text: 'intern' }]),
    ]
    await syncChangelogInbox(db, pulls, now)
    // zweiter Abgleich legt nichts doppelt an
    await syncChangelogInbox(db, pulls, now)
    const inbox = (await mine()).inbox
    const a = inbox.open.find(p => p.number === N)!
    expect(a).toMatchObject({ suggestion: 'Oben steht jetzt eine Statusleiste.', type: 'improved', area: 'Missionen', fromSection: true })
    expect(inbox.open.find(p => p.number === N + 1)).toMatchObject({ type: 'fixed', suggestion: `${tag} Fix: Kachel`, fromSection: false })
    expect(inbox.decided.find(p => p.number === N + 2)).toMatchObject({ status: 'internal' })

    const { id } = await createChangelogDraft(db, actor, now, `${tag} Mit PRs`)
    await changelogInboxAction(db, actor, { op: 'take', number: N, entryId: id })
    await changelogInboxAction(db, actor, { op: 'attach', number: N + 1, entryId: id, index: 0 })
    await expectError(changelogInboxAction(db, actor, { op: 'take', number: N, entryId: id }), 409, 'schon in einer Ausgabe')
    let entry = (await mine()).drafts.find(e => e.id === id)!
    expect(entry.items).toEqual([{ type: 'improved', area: 'Missionen', text: 'Oben steht jetzt eine Statusleiste.', visibility: 'all', prs: [N, N + 1], changes: [], image: null }])

    // „sobald live“: #N ist noch nicht ausgerollt → wartet; danach veröffentlicht der Takt
    const list = (live: boolean): PullList => ({ entries: pulls.map(p => p.number === N ? { ...p, live } : p), pendingCount: live ? 0 : 1, liveSince: null, fetchedAt: '', stale: false, repoUrl: '', deployUrl: null })
    await saveChangelogEntry(db, actor, id, { title: `${tag} Mit PRs`, items: entry.items })
    const w = await publishChangelogEntry(db, actor, id, { mode: 'live', channels: { bell: false, discord: false, important: false } }, { siteUrl: '', allLive: allLiveIn(list(false)) })
    expect(w.status).toBe('waiting_live')
    await publishDueChangelog(db, { siteUrl: '', allLive: allLiveIn(list(false)) })
    expect((await mine()).drafts.find(e => e.id === id)?.status).toBe('waiting_live')
    await publishDueChangelog(db, { siteUrl: '', allLive: allLiveIn(list(true)) })
    expect((await mine()).published.find(e => e.id === id)?.status).toBe('published')

    // Zurück in den Eingang nimmt den PR aus dem Punkt; Speichern ohne PR gibt ihn ebenfalls frei
    await changelogInboxAction(db, actor, { op: 'reopen', number: N + 1 })
    entry = (await mine()).published.find(e => e.id === id)!
    expect(entry.items[0]!.prs).toEqual([N])
    await saveChangelogEntry(db, actor, id, { title: `${tag} Mit PRs`, items: [{ ...entry.items[0]!, prs: [] }] })
    const after = (await mine()).inbox
    expect(after.open.map(p => p.number)).toEqual(expect.arrayContaining([N, N + 1]))
    await changelogInboxAction(db, actor, { op: 'internal', numbers: [N + 1] })
    expect((await mine()).inbox.decided.find(p => p.number === N + 1)?.status).toBe('internal')

    // Aus 07.1 auch ältere PRs übernehmen; Löschen der Ausgabe gibt PRs frei
    await ensureInboxPull(db, pull(N + 3, `${tag} Alt`, '2001-01-01T00:00:00Z'))
    const t = await changelogInboxAction(db, actor, { op: 'take', number: N + 3 })
    expect(t.entryId).toBeGreaterThan(0)
    await deleteChangelogEntry(db, actor, t.entryId!)
    expect((await mine()).inbox.open.some(p => p.number === N + 3)).toBe(true)
  })

  it('Weitere Repos: Eingang mit Standard-Bereich, ohne Eingang intern, Live-Stand, übernehmen und „sobald live“', async () => {
    const now = new Date()
    const base = { repo: 'muster/portal', token: '', branch: 'main', liveBranch: 'netcup', apiBase: 'https://example.invalid' }
    const add = async (repo: string, inbox: boolean) => {
      const [res] = await db.insert(s.githubRepo).values({
        repo, theme: 'Mods', color: 'gruen', source: 'pulls', branch: 'main', releaseBranch: 'release', inbox, area: 'Modset',
        visibility: 'all', inboxSince: new Date(now.getTime() - 86_400_000),
      })
      const [row] = await db.select().from(s.githubRepo).where(eq(s.githubRepo.id, res.insertId))
      return { view: { key: String(row!.id) }, row: row!, ...extraRepoConfig(base, row!, '') } as unknown as ExtraRepo
    }
    const mods = await add(`muster/${tag}-mods`, true)
    const quiet = await add(`muster/${tag}-leise`, false)
    const change = (x: ExtraRepo, ref: string, title: string, at: Date, live: boolean | null, body: DevChange['body'] = []): DevChange => ({
      key: `${x.view.key}:${ref}`, repo: x.view.key, kind: 'pull', ref, label: `#${ref}`, number: Number(ref), title, url: `https://example.test/${ref}`,
      author: 'muster', at: at.toISOString(), body, live, stack: null,
    })
    const old = new Date(now.getTime() - 3 * 86_400_000)
    const list = [
      change(mods, '42', `${tag} Neue Waffe`, now, false, [{ kind: 'h', text: 'Für Mitglieder' }, { kind: 'p', text: 'Neue Muster-Waffe.' }]),
      change(mods, '40', `${tag} Altes Modell`, old, true),
    ]
    expect(await syncExtraChanges(db, mods, list)).toBe(1)
    // zweiter Abgleich legt nichts doppelt an; ohne Eingang gleich intern
    expect(await syncExtraChanges(db, mods, list)).toBe(0)
    expect(await syncExtraChanges(db, quiet, [change(quiet, '7', `${tag} Leise`, now, true)])).toBe(0)
    const inbox = (await mine()).inbox
    const a = inbox.open.find(p => p.repo === mods.view.key)!
    expect(a).toMatchObject({ label: '#42', suggestion: 'Neue Muster-Waffe.', area: 'Modset', fromSection: true, number: null })
    expect(inbox.open.some(p => p.title === `${tag} Altes Modell`)).toBe(false)
    expect(inbox.decided.find(p => p.repo === quiet.view.key)).toMatchObject({ status: 'internal' })

    // Übernehmen als Punkt mit Verweis; „sobald live“ wartet, bis die Änderung im Release-Zweig ist
    const { id } = await createChangelogDraft(db, actor, now, `${tag} Mods`)
    await changelogInboxAction(db, actor, { op: 'take', change: a.change!, entryId: id })
    // Ältere Änderung nachträglich verknüpfen (z. B. aus „Änderung verknüpfen“)
    const oldId = await ensureExtraChange(db, mods, list[1]!)
    let entry = (await mine()).drafts.find(e => e.id === id)!
    expect(entry.items[0]).toMatchObject({ area: 'Modset', prs: [], changes: [a.change] })
    await saveChangelogEntry(db, actor, id, { title: `${tag} Mods`, items: [{ ...entry.items[0]!, changes: [a.change!, oldId] }] })
    const refs = (await mine()).changeRefs
    expect(refs[a.change!]).toMatchObject({ label: '#42', live: false, repo: mods.view.key })
    expect(refs[oldId]).toMatchObject({ live: true })
    const w = await publishChangelogEntry(db, actor, id, { mode: 'live', channels: { bell: false, discord: false, important: false } }, noGithub)
    expect(w.status).toBe('waiting_live')
    await publishDueChangelog(db, noGithub)
    expect((await mine()).drafts.find(e => e.id === id)?.status).toBe('waiting_live')
    await syncExtraChanges(db, mods, [{ ...list[0]!, live: true }])
    await publishDueChangelog(db, noGithub)
    expect((await mine()).published.find(e => e.id === id)?.status).toBe('published')

    // Zurück in den Eingang nimmt den Verweis aus dem Punkt; Löschen gibt alle frei
    await changelogInboxAction(db, actor, { op: 'reopen', change: oldId })
    entry = (await mine()).published.find(e => e.id === id)!
    expect(entry.items[0]!.changes).toEqual([a.change])
    await deleteChangelogEntry(db, actor, id)
    expect((await mine()).inbox.open.some(p => p.change === a.change)).toBe(true)
  })

  it('merkt sich den letzten Besuch', async () => {
    expect(await loadChangelogSeen(db, actor.id)).toBeNull()
    const at = new Date('2031-07-01T12:00:00.000Z')
    await markChangelogSeen(db, actor.id, at)
    expect((await loadChangelogSeen(db, actor.id))?.toISOString()).toBe(at.toISOString())
  })
})
