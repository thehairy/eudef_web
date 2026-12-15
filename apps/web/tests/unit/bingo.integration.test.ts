/**
 * Missions-Bingo gegen eine echte MySQL: Opt-in, Felder über Personen, Austeilen, eigene Abhakungen, Verwaltung, Bingo,
 * Abschluss im Minutentakt, Hauptschalter. Ohne DATABASE_URL übersprungen. Erfundene Personen.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { and, createDb, eq, inArray, like, schema as s } from '@eudef/db'
import { BINGO_FREE, BINGO_LINES, BINGO_SETTING, fieldRef, parseBingoRef } from '@eudef/domain'
import {
  addBingoField, bingoManageMark, bingoManageState, bingoPool, bingoState, bingoTabVisible, deleteBingoField, myBingo, reportEvent, runBingoTick,
  updateBingoField, withdrawReport,
  saveBingoSettings, setMyBingo,
} from '../../server/lib/bingo.ts'

const url = process.env.DATABASE_URL

describe.skipIf(!url)('Missions-Bingo gegen MySQL', () => {
  const { db, pool } = createDb({ url: url ?? '', connectionLimit: 4 })
  const tag = `bg${Date.now().toString(36)}`
  const ids: Record<'muster' | 'probe' | 'test' | 'gast', number> = { muster: 0, probe: 0, test: 0, gast: 0 }
  const actor = (k: keyof typeof ids) => ({ id: ids[k], callsign: `${tag}-${k}` })
  const start = new Date('2031-03-07T19:00:00Z')
  const end = new Date('2031-03-07T22:00:00Z')
  const during = new Date('2031-03-07T19:30:00Z')
  let missionId = 0
  let previous: unknown = null

  beforeAll(async () => {
    const [old] = await db.select().from(s.setting).where(eq(s.setting.key, BINGO_SETTING))
    previous = old?.value ?? null
    for (const k of Object.keys(ids) as (keyof typeof ids)[]) {
      ids[k] = (await db.insert(s.member).values({ callsign: `${tag}-${k}` }))[0].insertId
    }
    missionId = (await db.insert(s.mission).values({ type: 'main_event', status: 'published', title: `${tag} Op`, startsAt: start, endsAt: end, closedAt: end }))[0].insertId
    await db.insert(s.signup).values((['muster', 'probe', 'test', 'gast'] as const).map(k => ({ missionId, memberId: ids[k], status: 'yes' as const })))
    await saveBingoSettings(db, actor('muster'), { enabled: true, auto: { late_signoff: true, empty_slot: true, ended_early: true } })
  })

  afterAll(async () => {
    await db.delete(s.bingoField).where(like(s.bingoField.text, `${tag}%`))
    await db.delete(s.mission).where(eq(s.mission.id, missionId))
    await db.delete(s.notification).where(like(s.notification.dedupeKey, `bingo:${missionId}:%`))
    await db.delete(s.member).where(inArray(s.member.id, Object.values(ids)))
    if (previous == null) await db.delete(s.setting).where(eq(s.setting.key, BINGO_SETTING))
    else await db.update(s.setting).set({ value: previous }).where(eq(s.setting.key, BINGO_SETTING))
    await pool.end()
  })

  it('Opt-in: drei spielen mit, der Gast nicht; Felder nur über Mitspieler', async () => {
    for (const k of ['muster', 'probe', 'test'] as const) await setMyBingo(db, ids[k], { joined: true })
    expect(await myBingo(db, ids.probe)).toMatchObject({ enabled: true, joined: true, notify: true, aboutMe: [] })
    await addBingoField(db, actor('muster'), { text: `${tag} Probe yappt`, subjectId: ids.probe })
    await addBingoField(db, actor('probe'), { text: `${tag} Muster ohne Funk`, subjectId: ids.muster })
    await expect(addBingoField(db, actor('muster'), { text: `${tag} Gast zu spät`, subjectId: ids.gast })).rejects.toThrow(/spielt nicht mit/)
    await expect(addBingoField(db, actor('gast'), { text: `${tag} von außen`, subjectId: null })).rejects.toThrow(/angeschaltet/)
    await expect(addBingoField(db, actor('muster'), { text: `${tag} Probe YAPPT `, subjectId: null })).rejects.toThrow(/gibt es schon/)
    expect((await myBingo(db, ids.probe)).aboutMe?.map(f => f.text)).toEqual([`${tag} Probe yappt`])
  })

  it('Reiter nur für Mitspieler mit „Ja“; vor dem Beginn ist die Karte verdeckt', async () => {
    expect(await bingoTabVisible(db, missionId, ids.muster, new Date('2031-03-07T18:00:00Z'))).toBe(true)
    expect(await bingoTabVisible(db, missionId, ids.gast, new Date('2031-03-07T18:00:00Z'))).toBe(false)
    const pre = await bingoState(db, missionId, actor('muster'), new Date('2031-03-07T18:00:00Z'))
    expect(pre.phase).toBe('pre')
    expect(pre.card).toBeNull()
    expect(pre.waiting.map(w => w.callsign).sort()).toEqual([`${tag}-muster`, `${tag}-probe`, `${tag}-test`])
    await expect(bingoState(db, missionId, actor('gast'), during)).rejects.toThrow(/Konto/)
  })

  it('Zum Beginn bekommt jeder eine Karte ohne Felder über sich selbst', async () => {
    const st = await bingoState(db, missionId, actor('probe'), during)
    expect(st.phase).toBe('live')
    expect(st.card).toHaveLength(25)
    expect(st.card![12]!.ref).toBe(BINGO_FREE)
    expect(st.card!.some(c => c.text === `${tag} Probe yappt`)).toBe(false)
    const cards = await db.select().from(s.bingoCard).where(eq(s.bingoCard.missionId, missionId))
    expect(cards.map(c => c.memberId).sort()).toEqual([ids.muster, ids.probe, ids.test].sort())
  })

  it('Abhaken gilt nur für die eigene Karte; andere haken dasselbe Feld selbst ab', async () => {
    const mc = (await bingoState(db, missionId, actor('muster'), during)).card!
    const pc = (await bingoState(db, missionId, actor('probe'), during)).card!
    // ein Feld, das auf beiden Karten steht (allgemeine Felder gibt es im Test nur wenige: notfalls Probe-Karte anpassen)
    let shared = mc.find(c => c.kind === 'field' && pc.some(x => x.ref === c.ref))?.ref
    if (!shared) {
      shared = mc.find(c => c.kind === 'field')!.ref
      const cells = pc.map(c => c.ref)
      cells[0] = shared
      await db.update(s.bingoCard).set({ cells }).where(and(eq(s.bingoCard.missionId, missionId), eq(s.bingoCard.memberId, ids.probe)))
    }
    let st = await reportEvent(db, missionId, actor('muster'), shared, during)
    expect(st.card!.find(c => c.ref === shared)).toMatchObject({ on: true, mine: true })
    await expect(reportEvent(db, missionId, actor('muster'), shared, during)).rejects.toThrow(/Schon abgehakt/)
    // bei Probe bleibt es offen, bis Probe selbst abhakt
    expect((await bingoState(db, missionId, actor('probe'), during)).card!.find(c => c.ref === shared)!.on).toBe(false)
    st = await reportEvent(db, missionId, actor('probe'), shared, during)
    expect(st.card!.find(c => c.ref === shared)!.on).toBe(true)
    // nicht auf der eigenen Karte: kein Abhaken
    const notMine = mc.find(c => c.kind === 'field' && !st.card!.some(x => x.ref === c.ref))
    if (notMine) await expect(reportEvent(db, missionId, actor('probe'), notMine.ref, during)).rejects.toThrow(/nicht auf der Karte/)
    // Probe nimmt zurück, Muster bleibt abgehakt; fremde Abhakung zurücknehmen geht nicht
    const mine = st.feed.find(f => f.ref === shared && f.mine)!
    const other = st.feed.find(f => f.ref === shared && !f.mine)!
    await expect(withdrawReport(db, missionId, actor('probe'), other.id, during)).rejects.toThrow(/nur deine eigenen/)
    await withdrawReport(db, missionId, actor('probe'), mine.id, during)
    expect((await bingoState(db, missionId, actor('muster'), during)).card!.find(c => c.ref === shared)!.on).toBe(true)
  })

  it('Verwaltung sieht alle Karten und hakt für andere ab oder nimmt zurück', async () => {
    await expect(bingoManageState(db, missionId, actor('test'), during)).rejects.toThrow(/Bingo-Verwaltung/)
    const manager = { ...actor('gast'), permissions: ['bingo.manage'] }
    // Verwaltung ohne eigene Karte schaut zu
    expect(await bingoTabVisible(db, missionId, ids.gast, during, true)).toBe(true)
    expect(await bingoState(db, missionId, manager, during)).toMatchObject({ manage: true, spectator: true, card: null })
    let ms = await bingoManageState(db, missionId, manager, during)
    expect(ms.players.map(p => p.id).sort()).toEqual([ids.muster, ids.probe, ids.test].sort())
    const testCard = ms.players.find(p => p.id === ids.test)!
    const cell = testCard.cells.find(c => c.kind === 'field' && !c.on)!
    ms = await bingoManageMark(db, missionId, manager, { memberId: ids.test, ref: cell.ref, on: true }, during)
    expect(ms.players.find(p => p.id === ids.test)!.cells[cell.i]).toMatchObject({ on: true, by: `Verwaltung (${tag}-gast)` })
    const st = await bingoState(db, missionId, actor('test'), during)
    expect(st.card![cell.i]).toMatchObject({ on: true, byAdmin: true })
    expect(st.feed.find(f => f.ref === cell.ref && f.mine)?.setBy).toBe(`${tag}-gast`)
    ms = await bingoManageMark(db, missionId, manager, { memberId: ids.test, ref: cell.ref, on: false }, during)
    expect(ms.players.find(p => p.id === ids.test)!.cells[cell.i]!.on).toBe(false)
    await expect(bingoManageMark(db, missionId, manager, { memberId: ids.test, ref: 'free', on: true }, during)).rejects.toThrow(/Unbekanntes Feld/)
    const logs = await db.select().from(s.auditLog).where(and(eq(s.auditLog.actorId, ids.gast), like(s.auditLog.action, 'bingo.mark.%')))
    expect(logs.map(l => l.action).sort()).toEqual(['bingo.mark.remove', 'bingo.mark.set'])
  })

  it('Volle Reihe = Bingo mit Platz und Glocke', async () => {
    const card = (await bingoState(db, missionId, actor('muster'), during)).card!
    const line = BINGO_LINES.find(l => l.every(i => card[i]!.kind === 'field' || card[i]!.kind === 'person' || card[i]!.ref === BINGO_FREE))!
    let st = await bingoState(db, missionId, actor('muster'), during)
    for (const i of line) {
      const c = card[i]!
      if (c.ref === BINGO_FREE || st.card![i]!.on) continue
      // Felder über Muster stehen nie auf seiner Karte, also darf Muster selbst melden
      st = await reportEvent(db, missionId, actor('muster'), c.ref, during)
    }
    expect(st.me).toMatchObject({ best: 5, rank: 1 })
    expect(st.card!.filter(c => c.win)).toHaveLength(5)
    expect(st.players[0]).toMatchObject({ id: ids.muster, rank: 1 })
    const [note] = await db.select().from(s.notification).where(eq(s.notification.dedupeKey, `bingo:${missionId}:${ids.muster}`))
    expect(note?.title).toContain(`${tag}-muster`)
  })

  it('Wer Bingo ausschaltet, fällt raus; Felder über ihn verschwinden', async () => {
    await setMyBingo(db, ids.probe, { joined: false })
    const pool = await bingoPool(db, actor('muster'))
    expect(pool.fields.some(f => f.text === `${tag} Probe yappt`)).toBe(false)
    const st = await bingoState(db, missionId, actor('muster'), during)
    expect(st.players.map(p => p.id)).not.toContain(ids.probe)
    await setMyBingo(db, ids.probe, { joined: true })
  })

  it('Genannte Person darf ihr Feld löschen, andere nicht', async () => {
    const [f] = await db.select().from(s.bingoField).where(and(eq(s.bingoField.subjectId, ids.muster), like(s.bingoField.text, `${tag}%`)))
    await expect(deleteBingoField(db, actor('test'), f!.id)).rejects.toThrow(/Löschen dürfen/)
    await deleteBingoField(db, actor('muster'), f!.id)
    expect(parseBingoRef(fieldRef(f!.id))).toEqual({ kind: 'field', id: f!.id })
    expect((await db.select().from(s.bingoField).where(eq(s.bingoField.id, f!.id))).length).toBe(0)
  })

  let editId = 0
  it('Portal-Felder: nur Superuser legt an und bearbeitet; Felder von Mitgliedern nicht bearbeitbar; gesperrt in laufender Runde', async () => {
    const su = { ...actor('gast'), isSuperuser: true }
    await expect(addBingoField(db, actor('test'), { text: `${tag} Funk vergessen`, subjectId: null, portal: true })).rejects.toThrow(/nur die Bingo-Verwaltung/)
    // ohne eigenes Opt-in, ohne Ersteller („Portal“)
    editId = (await addBingoField(db, su, { text: `${tag} Funk vergessen`, subjectId: null, portal: true })).id
    const [created] = await db.select().from(s.bingoField).where(eq(s.bingoField.id, editId))
    expect(created?.createdById).toBeNull()
    await expect(updateBingoField(db, actor('test'), editId, { text: `${tag} anders`, subjectId: null })).rejects.toThrow(/nur die Bingo-Verwaltung/)
    await expect(updateBingoField(db, su, editId, { text: `${tag} Probe yappt`, subjectId: null })).rejects.toThrow(/gibt es schon/)
    await expect(updateBingoField(db, su, editId, { text: `${tag} Funk vergessen`, subjectId: ids.gast })).rejects.toThrow(/spielt nicht mit/)
    // Recht „Bingo verwalten“ (bingo.manage) reicht wie Superuser
    const manager = { ...actor('test'), permissions: ['bingo.manage'] }
    await updateBingoField(db, manager, editId, { text: `${tag} Funk vergessen!`, subjectId: null })
    await updateBingoField(db, manager, editId, { text: `${tag} Funk vergessen`, subjectId: null })
    expect((await bingoPool(db, manager)).fields.find(f => f.id === editId)?.canEdit).toBe(true)
    // ein Feld eines Mitglieds: auch der Superuser bearbeitet es nicht
    const [own] = await db.select().from(s.bingoField).where(and(eq(s.bingoField.createdById, ids.muster), like(s.bingoField.text, `${tag}%`)))
    await expect(updateBingoField(db, su, own!.id, { text: `${tag} umgeschrieben`, subjectId: null })).rejects.toThrow(/löschen und neu/)
    const pool = await bingoPool(db, su)
    expect(pool.fields.find(f => f.id === own!.id)?.canEdit).toBe(false)
    expect((await bingoPool(db, actor('test'))).fields.find(f => f.id === editId)?.canEdit).toBe(false)
    // noch auf keiner Karte: sofort änderbar, auch die Person
    await updateBingoField(db, su, editId, { text: `${tag}  Funk  vergessen (Muster)`, subjectId: ids.muster })
    expect((await bingoPool(db, su)).fields.find(f => f.id === editId)).toMatchObject({ text: `${tag} Funk vergessen (Muster)`, subjectId: ids.muster, canEdit: true })
    // liegt es auf einer Karte der laufenden Runde, ist es gesperrt
    const [card] = await db.select().from(s.bingoCard).where(and(eq(s.bingoCard.missionId, missionId), eq(s.bingoCard.memberId, ids.test)))
    await db.update(s.bingoCard).set({ cells: [...card!.cells.slice(0, 24), fieldRef(editId)] })
      .where(and(eq(s.bingoCard.missionId, missionId), eq(s.bingoCard.memberId, ids.test)))
    await expect(updateBingoField(db, su, editId, { text: `${tag} Funk weg`, subjectId: null })).rejects.toThrow(/laufenden Runde/)
    // unverändert speichern ist kein Fehler
    expect(await updateBingoField(db, su, editId, { text: `${tag} Funk vergessen (Muster)`, subjectId: ids.muster })).toEqual({ ok: true })
  })

  it('Nach dem Ende schließt der Minutentakt die Runde ab (Discord-Post aus)', async () => {
    const after = new Date('2031-03-07T22:01:00Z')
    const res = await runBingoTick(db, '', after)
    expect(res.finished).toBeGreaterThanOrEqual(1)
    const [round] = await db.select().from(s.bingoRound).where(eq(s.bingoRound.missionId, missionId))
    expect(round?.finishedAt?.toISOString()).toBe(after.toISOString())
    expect(round?.postedAt).toBeNull()
    await expect(reportEvent(db, missionId, actor('test'), 'f1', after)).rejects.toThrow(/solange die Mission läuft/)
  })

  it('Nach der Runde lässt sich das Feld wieder bearbeiten', async () => {
    await updateBingoField(db, { ...actor('gast'), isSuperuser: true }, editId, { text: `${tag} Funk weg`, subjectId: null })
    const [f] = await db.select().from(s.bingoField).where(eq(s.bingoField.id, editId))
    expect(f).toMatchObject({ text: `${tag} Funk weg`, subjectId: null })
  })

  it('Hauptschalter aus: kein Reiter, keine Konto-Karte', async () => {
    await saveBingoSettings(db, actor('muster'), { enabled: false, auto: { late_signoff: true, empty_slot: true, ended_early: true } })
    expect(await bingoTabVisible(db, missionId, ids.muster, during)).toBe(false)
    expect(await myBingo(db, ids.muster)).toEqual({ enabled: false })
    await expect(bingoState(db, missionId, actor('muster'), during)).rejects.toThrow(/ausgeschaltet/)
  })
})
