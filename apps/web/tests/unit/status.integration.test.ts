/**
 * Serverstatus gegen MySQL: Zustände aus Prüfungen (mit ersetzten Probes), Ausfall nach drei Fehlversuchen mit
 * automatischer Störungsmeldung, Entwarnung, Wartung, Meldungen, Sichten (öffentlich ohne Namen), Aufräumen.
 * Ohne DATABASE_URL übersprungen. Erfundene Namen mit Lauf-Präfix.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createDb, eq, like, schema as s } from '@eudef/db'
import { STATUS_SETTING } from '@eudef/domain'
import { pruneStatus, runStatusCheck } from '../../server/lib/status/engine.ts'
import { addNoticeUpdate, createNotice, deleteNotice } from '../../server/lib/status/notices.ts'
import type { ProbeResult } from '../../server/lib/status/probes.ts'
import { DEFAULT_STATUS_SETTINGS, saveStatusSettings } from '../../server/lib/status/settings.ts'
import { statusPage, statusSummary } from '../../server/lib/status/views.ts'

const url = process.env.DATABASE_URL

describe.skipIf(!url)('Serverstatus gegen MySQL', { timeout: 30_000 }, () => {
  const { db, pool } = createDb({ url: url ?? '', connectionLimit: 4 })
  const tag = `st${Date.now().toString(36)}`
  let actorId = 0
  let saved: unknown = undefined
  const t0 = new Date(Date.UTC(2026, 11, 7, 12, 0))
  const at = (min: number) => new Date(t0.getTime() + min * 60_000)
  const env = { gameserverAddress: '', skilltreeUrl: '' }
  const ts = { host: '', queryPort: 10011, serverPort: 9987, username: '', password: '' } as never

  let game: ProbeResult = { outcome: 'ok', latencyMs: 20, info: {} }
  const gameOk = (): ProbeResult => ({
    outcome: 'ok',
    latencyMs: 20,
    info: { name: 'Probe-Server', map: 'Altis', mission: 'Probe-Einsatz', players: 2, max: 64, password: false, version: '2.20', playerNames: [`${tag}-muster`, 'Gast-Probe'] },
  })
  const lms: ProbeResult = { outcome: 'slow', latencyMs: 2500, info: {} }
  // Gameserver heißen im Status `gs:<id>` (seit 09.12.2026 mehrere Server); der Testserver wird in beforeAll angelegt
  let G = ''
  let serverId = 0
  const tick = (min: number) => runStatusCheck(db, env, ts, 'https://portal.example', at(min), {
    probes: { [G]: async () => game, skilltree: async () => lms },
  })

  const clear = async () => {
    await db.delete(s.statusNotice)
    await db.delete(s.statusSample)
    await db.delete(s.statusService)
  }

  beforeAll(async () => {
    const [row] = await db.select().from(s.setting).where(eq(s.setting.key, STATUS_SETTING))
    saved = row?.value
    actorId = (await db.insert(s.member).values({ callsign: `${tag}-muster` }))[0].insertId
    serverId = (await db.insert(s.gameServer).values({ name: 'Probe-Server', host: '203.0.113.9' }))[0].insertId
    G = `gs:${serverId}`
    await clear()
    const off = structuredClone(DEFAULT_STATUS_SETTINGS)
    off.teamspeak.enabled = false
    off.gameserver.enabled = false
    off.skilltree.enabled = false
    off.portal.enabled = false
    off.gameserver.offWithoutEvent = false
    off.public = true
    await saveStatusSettings(db, { id: actorId, callsign: `${tag}-muster` }, off)
  })

  afterAll(async () => {
    await clear()
    if (saved === undefined) await db.delete(s.setting).where(eq(s.setting.key, STATUS_SETTING))
    else await db.update(s.setting).set({ value: saved as never }).where(eq(s.setting.key, STATUS_SETTING))
    await db.delete(s.auditLog).where(eq(s.auditLog.actorId, actorId))
    await db.delete(s.notification).where(like(s.notification.dedupeKey, 'status.%'))
    await db.delete(s.member).where(eq(s.member.id, actorId))
    await db.delete(s.gameServer).where(eq(s.gameServer.id, serverId))
    await pool.end()
  })

  it('erste Prüfung legt die Dienste an; langsam bleibt langsam', async () => {
    game = gameOk()
    const res = await tick(0)
    expect(res.states).toEqual({ [G]: 'ok', skilltree: 'slow' })
    const summary = await statusSummary(db, at(0))
    expect(summary.overall).toBe('slow')
  })

  it('erst der dritte Fehlversuch gilt als Ausfall und öffnet eine Störungsmeldung', async () => {
    game = { outcome: 'fail', latencyMs: null, info: {}, error: 'Keine Antwort vom Gameserver.' }
    expect((await tick(1)).states[G]).toBe('ok')
    expect((await tick(2)).states[G]).toBe('ok')
    expect((await tick(3)).states[G]).toBe('down')
    const notices = await db.select().from(s.statusNotice)
    expect(notices).toHaveLength(1)
    expect(notices[0]).toMatchObject({ kind: 'incident', auto: true, title: 'Probe-Server nicht erreichbar', resolvedAt: null })
    // Kennzahlen der letzten erfolgreichen Prüfung bleiben, als veraltet markiert
    const [row] = await db.select().from(s.statusService).where(eq(s.statusService.key, G))
    expect(row?.info).toMatchObject({ mission: 'Probe-Einsatz', stale: true })
    expect(row?.noticeId).toBe(notices[0]!.id)
  })

  it('erfolgreiche Prüfung beendet die automatische Meldung mit Dauer', async () => {
    game = gameOk()
    expect((await tick(10)).states[G]).toBe('ok')
    const [n] = await db.select().from(s.statusNotice)
    expect(n?.resolvedAt?.getTime()).toBe(at(10).getTime())
    const updates = await db.select().from(s.statusNoticeUpdate).where(eq(s.statusNoticeUpdate.noticeId, n!.id))
    expect(updates.map(u => u.text).at(-1)).toMatch(/^Wieder erreichbar nach/)
  })

  it('während einer Wartung zählt ein Fehlversuch als Wartung, nicht als Ausfall', async () => {
    const { id } = await createNotice(db, { id: actorId, callsign: `${tag}-muster` }, {
      kind: 'maintenance', title: 'Modset-Update', body: '', services: [G], startsAt: at(15), endsAt: at(60), discordPost: false, notifyAll: false,
    })
    game = { outcome: 'fail', latencyMs: null, info: {}, error: 'Keine Antwort vom Gameserver.' }
    expect((await tick(20)).states[G]).toBe('maint')
    expect(await db.select().from(s.statusNotice).where(eq(s.statusNotice.auto, true))).toHaveLength(1)
    // Auch erreichbar bleibt es Wartung, solange die Meldung läuft
    game = gameOk()
    expect((await tick(25)).states[G]).toBe('maint')
    await addNoticeUpdate(db, { id: actorId, callsign: `${tag}-muster` }, id, 'Früher fertig.', true, at(26))
    const [n] = await db.select().from(s.statusNotice).where(eq(s.statusNotice.id, id))
    expect(n?.resolvedAt).not.toBeNull()
    expect((await tick(27)).states[G]).toBe('ok')
  })

  it('Sichten: öffentlich ohne Spielernamen, Mitglieder sehen Mitglieder hervorgehoben', async () => {
    const pub = await statusPage(db, 'public', { memberId: null }, at(30))
    const gPub = pub.services.find(x => x.key === G)!
    expect(JSON.stringify(gPub.info)).not.toContain(tag)
    expect(pub.notices.every(n => n.updates.every(u => !('author' in u) || u.author === null))).toBe(true)

    const mem = await statusPage(db, 'member', { memberId: actorId }, at(30))
    const gMem = mem.services.find(x => x.key === G)!
    expect(JSON.stringify(gMem.info)).toContain(`${tag}-muster`)
    expect(gMem.history.length).toBeGreaterThan(0)
    expect(mem.notices.map(n => n.title)).toContain('Modset-Update')
  })

  it('abgeschaltete Dienste verschwinden; Aufräumen löscht alte Messwerte', async () => {
    await runStatusCheck(db, env, ts, '', at(31), { probes: { [G]: async () => gameOk() } })
    expect((await db.select().from(s.statusService)).map(r => r.key)).toEqual([G])

    const old = new Date(t0.getTime() - 40 * 86_400_000)
    await db.insert(s.statusSample).values({ service: G, at: old, state: 'ok', latencyMs: 10 })
    const res = await pruneStatus(db, t0)
    expect(res.samples).toBe(1)

    const [n] = await db.select().from(s.statusNotice).where(eq(s.statusNotice.title, 'Modset-Update'))
    await deleteNotice(db, { id: actorId, callsign: `${tag}-muster` }, n!.id)
    expect(await db.select().from(s.statusNotice).where(eq(s.statusNotice.id, n!.id))).toHaveLength(0)
  })
})
