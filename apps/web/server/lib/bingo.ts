/**
 * Missions-Bingo (Regeln in @eudef/domain bingo.ts, Tabellen in packages/db schema/bingo.ts).
 *
 * Ablauf: Mitglieder schalten Bingo im Konto an (bingo_player). Zum Missionsbeginn teilt das Portal jedem Mitspieler
 * (Rückmeldung „Ja“ oder eingeteilt, Bingo an) eine Karte aus. Wer später dazukommt, bekommt seine Karte beim ersten
 * Öffnen. Jeder hakt nur auf seiner eigenen Karte ab (BUG-24, 15.12.2026); automatische Felder des Portals gelten für
 * alle. Die Bingo-Verwaltung (Recht bingo.manage) sieht und korrigiert die Abhakungen aller in einer Seitenleiste des
 * Reiters. Bingo wird aus den Abhakungen berechnet, nicht gespeichert. Nach dem Ende schließt der Minutentakt die Runde ab und
 * postet das Ergebnis, wenn das unter Verbindungen → Discord eingeschaltet ist (Standard aus).
 *
 * Hauptschalter im Adminpanel (setting 'bingo', Standard aus): aus = kein Reiter, keine Konto-Karte, keine Runden.
 * Felder über eine Person zählen nur, solange sie selbst mitspielt; schaltet sie Bingo aus, verschwinden sie überall.
 */
import { and, asc, eq, gte, inArray, isNull, lte, or, schema as s } from '@eudef/db'
import {
  autoRef, BINGO_AUTO, BINGO_AUTO_LABEL, BINGO_FREE, BINGO_NEEDED, BINGO_SETTING, type BingoAutoKey, bingoFieldProblem,
  type BingoPhase, bingoPhase, type BingoSettings, cardProgress, dealCard, eligibleRefs, fieldRef, firstBingo,
  marksFor, normalizeBingoSettings, parseBingoRef, seedOf,
} from '@eudef/domain'
import { buildMessage, messageConfig } from './discord-messages.ts'
import { loadStoredSettings } from './discord-settings.ts'
import { type Actor, ServiceError } from './member-admin.ts'
import { notifyMembers } from './notifications.ts'
import { enqueuePost } from './outbox.ts'
import type { Db } from './people.ts'

const HOUR = 3_600_000

/* ── Einstellungen ─────────────────────────────────────────────────────────── */

export async function loadBingoSettings(db: Db): Promise<BingoSettings> {
  const [row] = await db.select({ value: s.setting.value }).from(s.setting).where(eq(s.setting.key, BINGO_SETTING)).limit(1)
  return normalizeBingoSettings(row?.value)
}

export async function saveBingoSettings(db: Db, actor: Actor, input: BingoSettings) {
  const value = normalizeBingoSettings(input)
  await db.insert(s.setting).values({ key: BINGO_SETTING, value, updatedById: actor.id })
    .onDuplicateKeyUpdate({ set: { value, updatedById: actor.id } })
  await db.insert(s.auditLog).values({ actorId: actor.id, action: 'bingo.settings', entity: 'setting', entityId: BINGO_SETTING, data: { enabled: value.enabled } })
  return value
}

async function requireEnabled(db: Db): Promise<BingoSettings> {
  const st = await loadBingoSettings(db)
  if (!st.enabled) throw new ServiceError('Missions-Bingo ist im Adminpanel ausgeschaltet.', 404)
  return st
}

/* ── Mitspieler und Feldpool ──────────────────────────────────────────────── */

/** Alle, die Bingo angeschaltet haben (nur aktive Mitglieder) */
async function optedIn(db: Db): Promise<Map<number, { callsign: string, notify: boolean }>> {
  const rows = await db.select({ id: s.bingoPlayer.memberId, notify: s.bingoPlayer.notify, callsign: s.member.callsign })
    .from(s.bingoPlayer).innerJoin(s.member, eq(s.member.id, s.bingoPlayer.memberId))
    .where(and(isNull(s.member.dischargedOn), eq(s.member.kind, 'person')))
  return new Map(rows.map(r => [r.id, { callsign: r.callsign, notify: r.notify }]))
}

/** Mitspieler einer Mission: Bingo an und Rückmeldung „Ja“ oder in einem Slot eingeteilt */
async function missionPlayerIds(db: Db, missionId: number, opted: ReadonlyMap<number, unknown>): Promise<number[]> {
  const [yes, seated] = await Promise.all([
    db.select({ id: s.signup.memberId }).from(s.signup).where(and(eq(s.signup.missionId, missionId), eq(s.signup.status, 'yes'))),
    db.select({ id: s.slotAssignment.memberId }).from(s.slotAssignment).where(eq(s.slotAssignment.missionId, missionId)),
  ])
  return [...new Set([...yes, ...seated].map(r => r.id))].filter(id => opted.has(id)).sort((a, b) => a - b)
}

interface PoolRow { id: number, text: string, subjectId: number | null, createdById: number | null }

async function loadPool(db: Db): Promise<PoolRow[]> {
  return db.select({ id: s.bingoField.id, text: s.bingoField.text, subjectId: s.bingoField.subjectId, createdById: s.bingoField.createdById })
    .from(s.bingoField).orderBy(asc(s.bingoField.text))
}

const activeAuto = (st: BingoSettings) => BINGO_AUTO.filter(k => st.auto[k])

/* ── Runde und Karten ─────────────────────────────────────────────────────── */

interface MissionRow { id: number, title: string, status: string, startsAt: Date, endsAt: Date, closedAt: Date | null, plannedEndsAt: Date | null, abortedAt: Date | null }

async function loadMission(db: Db, missionId: number): Promise<MissionRow | null> {
  const [m] = await db.select({
    id: s.mission.id, title: s.mission.title, status: s.mission.status, startsAt: s.mission.startsAt, endsAt: s.mission.endsAt,
    closedAt: s.mission.closedAt, plannedEndsAt: s.mission.plannedEndsAt, abortedAt: s.mission.abortedAt,
  }).from(s.mission).where(eq(s.mission.id, missionId))
  return m ?? null
}

function isDuplicate(e: unknown): boolean {
  for (let c: unknown = e, i = 0; c && i < 4; c = (c as { cause?: unknown }).cause, i++) {
    if ((c as { code?: string }).code === 'ER_DUP_ENTRY') return true
  }
  return false
}

/** Karte austeilen; null, wenn der Pool zu klein ist. Vorhandene Karte bleibt. */
async function dealFor(db: Db, missionId: number, memberId: number, players: ReadonlySet<number>, pool: readonly PoolRow[], st: BingoSettings, now: Date) {
  const opted = pool.filter(f => f.subjectId == null || players.has(f.subjectId))
  const cells = dealCard(eligibleRefs(opted, players, memberId, activeAuto(st)), seedOf(`${missionId}:${memberId}:${now.getTime()}`))
  if (!cells) return null
  try {
    await db.insert(s.bingoCard).values({ missionId, memberId, cells, dealtAt: now })
  }
  catch (e) {
    if (!isDuplicate(e)) throw e
  }
  return cells
}

/** Ab Beginn: Runde anlegen und allen Mitspielern Karten austeilen (idempotent) */
async function ensureRound(db: Db, m: MissionRow, st: BingoSettings, now: Date) {
  if (bingoPhase(m, now) !== 'live') return
  const [round] = await db.select().from(s.bingoRound).where(eq(s.bingoRound.missionId, m.id))
  if (round) return
  try {
    await db.insert(s.bingoRound).values({ missionId: m.id, dealtAt: now })
  }
  catch (e) {
    if (isDuplicate(e)) return
    throw e
  }
  const opted = await optedIn(db)
  const players = await missionPlayerIds(db, m.id, opted)
  const pool = await loadPool(db)
  for (const id of players) await dealFor(db, m.id, id, new Set(players), pool, st, now)
}

/** Automatische Felder setzen, die das Portal erkennt (Meldung ohne Person) */
async function autoReports(db: Db, m: MissionRow, st: BingoSettings, now: Date) {
  const want: BingoAutoKey[] = []
  if (st.auto.late_signoff) {
    const late = await db.select({ id: s.signup.memberId }).from(s.signup).where(and(
      eq(s.signup.missionId, m.id), eq(s.signup.status, 'no'),
      gte(s.signup.updatedAt, new Date(m.startsAt.getTime() - HOUR)), lte(s.signup.updatedAt, m.startsAt),
    )).limit(1)
    if (late.length) want.push('late_signoff')
  }
  if (st.auto.empty_slot && now >= m.startsAt) {
    const groups = await db.select({ id: s.slotGroup.id, mode: s.slotGroup.mode, isOpen: s.slotGroup.isOpen }).from(s.slotGroup).where(eq(s.slotGroup.missionId, m.id))
    const used = groups.filter(g => g.mode === 'on' || (g.mode === 'on_demand' && g.isOpen)).map(g => g.id)
    if (used.length) {
      const [slots, taken] = await Promise.all([
        db.select({ id: s.slot.id }).from(s.slot).where(inArray(s.slot.groupId, used)),
        db.select({ id: s.slotAssignment.slotId }).from(s.slotAssignment).where(eq(s.slotAssignment.missionId, m.id)),
      ])
      const takenIds = new Set(taken.map(t => t.id))
      if (slots.some(x => !takenIds.has(x.id))) want.push('empty_slot')
    }
  }
  if (st.auto.ended_early && ((m.plannedEndsAt && m.endsAt < m.plannedEndsAt) || m.abortedAt)) want.push('ended_early')
  if (!want.length) return
  const have = new Set((await db.select({ ref: s.bingoReport.ref }).from(s.bingoReport).where(eq(s.bingoReport.missionId, m.id))).map(r => r.ref))
  for (const k of want) {
    if (have.has(autoRef(k))) continue
    try {
      await db.insert(s.bingoReport).values({ missionId: m.id, ref: autoRef(k), reportedById: null, at: now })
    }
    catch (e) {
      if (!isDuplicate(e)) throw e
    }
  }
}

/* ── Stand einer Runde ────────────────────────────────────────────────────── */

interface Mark { id: number, ref: string, by: number | null, setBy: number | null, at: Date }

interface RoundData {
  m: MissionRow
  st: BingoSettings
  phase: BingoPhase
  round: typeof s.bingoRound.$inferSelect | null
  opted: Map<number, { callsign: string, notify: boolean }>
  players: number[]
  pool: Map<number, PoolRow>
  cards: Map<number, string[]>
  /** Alle Abhakungen in Reihenfolge; `by` = Karte (null = automatisch, gilt für alle), `setBy` = Verwaltung */
  reports: Mark[]
  /** Abhakungen von Feldern, die noch im Spiel sind */
  valid: Mark[]
}

/** Namen der Verwaltung, die für andere abgehakt hat (spielt oft selbst nicht mit) */
async function setterNames(db: Db, d: Pick<RoundData, 'reports' | 'opted'>): Promise<(id: number) => string> {
  const ids = [...new Set(d.reports.map(r => r.setBy).filter((x): x is number => x != null && !d.opted.has(x)))]
  const extra = ids.length ? new Map((await db.select({ id: s.member.id, c: s.member.callsign }).from(s.member).where(inArray(s.member.id, ids))).map(r => [r.id, r.c])) : new Map<number, string>()
  return id => extra.get(id) ?? d.opted.get(id)?.callsign ?? 'ehemaliges Mitglied'
}

/** Ist das Feld (noch) im Spiel? Gelöschte Felder und Felder über Personen ohne Bingo nicht. */
function liveRef(ref: string, d: Pick<RoundData, 'pool' | 'opted' | 'st'>): boolean {
  const r = parseBingoRef(ref)
  if (!r) return false
  if (r.kind === 'free') return true
  if (r.kind === 'auto') return d.st.auto[r.key]
  const f = d.pool.get(r.id)
  return !!f && (f.subjectId == null || d.opted.has(f.subjectId))
}

async function loadRound(db: Db, m: MissionRow, st: BingoSettings, now: Date): Promise<RoundData> {
  const [roundRows, opted, poolRows, cardRows, reportRows, players] = await Promise.all([
    db.select().from(s.bingoRound).where(eq(s.bingoRound.missionId, m.id)),
    optedIn(db),
    loadPool(db),
    db.select().from(s.bingoCard).where(eq(s.bingoCard.missionId, m.id)),
    db.select().from(s.bingoReport).where(eq(s.bingoReport.missionId, m.id)).orderBy(asc(s.bingoReport.at), asc(s.bingoReport.id)),
    optedIn(db).then(o => missionPlayerIds(db, m.id, o)),
  ])
  const pool = new Map(poolRows.map(f => [f.id, f]))
  const base = { pool, opted, st }
  const reports = reportRows.map(r => ({ id: r.id, ref: r.ref, by: r.reportedById, setBy: r.setById, at: r.at }))
  return {
    m,
    st,
    phase: bingoPhase(m, now),
    round: roundRows[0] ?? null,
    opted,
    players,
    pool,
    // Karten von Personen, die Bingo ausgeschaltet haben, spielen nicht mehr mit
    cards: new Map(cardRows.filter(c => opted.has(c.memberId)).map(c => [c.memberId, c.cells])),
    reports,
    valid: reports.filter(r => liveRef(r.ref, base)),
  }
}

interface Standing { memberId: number, callsign: string, best: number, bingoAt: Date | null, bingoReportId: number | null, line: readonly number[] | null, rank: number | null }

function standings(d: RoundData): Standing[] {
  const rows = [...d.cards.entries()].map(([memberId, cells]) => {
    const marks = marksFor(d.valid, memberId)
    const idx = firstBingo(cells, marks.map(x => x.ref))
    const p = cardProgress(cells, new Set(marks.map(x => x.ref)))
    const hit = idx == null ? null : marks[idx]!
    return { memberId, callsign: d.opted.get(memberId)?.callsign ?? '?', best: p.best, bingoAt: hit?.at ?? null, bingoReportId: hit?.id ?? null, line: p.line, rank: null as number | null }
  })
  // Reihenfolge der Abhakung, die die Reihe vollgemacht hat; dieselbe (automatische) Abhakung = gleicher Platz
  const order = new Map(d.valid.map((v, i) => [v.id, i]))
  const winners = rows.filter(r => r.bingoReportId != null).sort((a, b) => order.get(a.bingoReportId!)! - order.get(b.bingoReportId!)!)
  let rank = 0
  let prev: number | null = null
  for (const [i, w] of winners.entries()) {
    if (w.bingoReportId !== prev) rank = i + 1
    w.rank = rank
    prev = w.bingoReportId
  }
  return rows.sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99) || b.best - a.best || a.callsign.localeCompare(b.callsign, 'de'))
}

function cellText(ref: string, d: RoundData): { text: string, kind: 'free' | 'field' | 'person' | 'auto' | 'gone' } {
  const r = parseBingoRef(ref)
  if (!r) return { text: 'Feld entfernt', kind: 'gone' }
  if (r.kind === 'free') return { text: 'EUDEF', kind: 'free' }
  if (r.kind === 'auto') return d.st.auto[r.key] ? { text: BINGO_AUTO_LABEL[r.key].text, kind: 'auto' } : { text: 'Feld entfernt', kind: 'gone' }
  if (!liveRef(ref, d)) return { text: 'Feld entfernt', kind: 'gone' }
  const f = d.pool.get(r.id)!
  return { text: f.text, kind: f.subjectId == null ? 'field' : 'person' }
}

/** Darf der Reiter „Bingo“ für diese Person erscheinen? */
export async function bingoTabVisible(db: Db, missionId: number, memberId: number, now = new Date(), manager = false): Promise<boolean> {
  const st = await loadBingoSettings(db)
  if (!st.enabled) return false
  const m = await loadMission(db, missionId)
  if (!m || bingoPhase(m, now) === 'off') return false
  // Die Bingo-Verwaltung sieht den Reiter immer (Seitenleiste „Abhakungen verwalten“), auch ohne eigene Karte
  if (manager) return true
  const [me] = await db.select({ id: s.bingoPlayer.memberId }).from(s.bingoPlayer).where(eq(s.bingoPlayer.memberId, memberId))
  if (!me) return false
  const [card] = await db.select({ id: s.bingoCard.memberId }).from(s.bingoCard).where(and(eq(s.bingoCard.missionId, missionId), eq(s.bingoCard.memberId, memberId)))
  if (card) return true
  const [yes] = await db.select({ id: s.signup.memberId }).from(s.signup).where(and(eq(s.signup.missionId, missionId), eq(s.signup.memberId, memberId), eq(s.signup.status, 'yes')))
  const [seat] = await db.select({ id: s.slotAssignment.memberId }).from(s.slotAssignment).where(and(eq(s.slotAssignment.missionId, missionId), eq(s.slotAssignment.memberId, memberId)))
  return !!yes || !!seat
}

/**
 * Reiter „Bingo“: Karte, Mitspieler mit Fortschritt, Abhakungen. Teilt bei Bedarf Karten aus.
 * `readOnly` (08 Als Mitglied ansehen): nur lesen, keine Runde anlegen, keine Meldungen setzen, keine Karte austeilen.
 * Die Bingo-Verwaltung darf auch ohne eigene Karte zuschauen (`manage`, Seitenleiste mit allen Karten).
 */
export async function bingoState(db: Db, missionId: number, viewer: BingoViewer, now = new Date(), opts: { readOnly?: boolean } = {}) {
  const st = await requireEnabled(db)
  const m = await loadMission(db, missionId)
  if (!m) throw new ServiceError('Mission nicht gefunden.', 404)
  if (!opts.readOnly) {
    await ensureRound(db, m, st, now)
    if (bingoPhase(m, now) !== 'off') await autoReports(db, m, st, now)
  }
  let d = await loadRound(db, m, st, now)
  const manage = canManageBingo(viewer) && !opts.readOnly
  const isPlayer = d.opted.has(viewer.id)
  if (!isPlayer && !manage) throw new ServiceError('Schalte Bingo erst unter Konto & Datenschutz an.', 403)
  // Später dazugekommen: Karte beim ersten Öffnen während der Runde
  if (!opts.readOnly && isPlayer && d.phase === 'live' && d.round && !d.cards.has(viewer.id) && d.players.includes(viewer.id)) {
    await dealFor(db, m.id, viewer.id, new Set(d.players), [...d.pool.values()], st, now)
    d = await loadRound(db, m, st, now)
  }
  const spectator = !d.cards.has(viewer.id) && !(isPlayer && d.players.includes(viewer.id))
  if (spectator && !manage) throw new ServiceError('Bingo spielen alle mit „Ja“ oder Slot in dieser Mission.', 403)

  const table = standings(d)
  const me = table.find(x => x.memberId === viewer.id) ?? null
  const myCells = d.cards.get(viewer.id) ?? null
  const mine = new Map(marksFor(d.valid, viewer.id).map(v => [v.ref, v]))
  const win = new Set(me?.line ?? [])
  const callsign = (id: number | null) => (id == null ? 'Portal' : d.opted.get(id)?.callsign ?? 'ehemaliger Mitspieler')
  const poolSize = eligibleRefs([...d.pool.values()].filter(f => f.subjectId == null || d.opted.has(f.subjectId)), new Set(d.players), viewer.id, activeAuto(st)).length
  const setName = await setterNames(db, d)
  const winnerOf = new Map<number, string[]>()
  for (const w of table) {
    if (w.bingoReportId == null) continue
    winnerOf.set(w.bingoReportId, [...(winnerOf.get(w.bingoReportId) ?? []), w.callsign])
  }

  return {
    missionId: m.id,
    phase: d.phase,
    startsAt: m.startsAt.toISOString(),
    endsAt: m.endsAt.toISOString(),
    dealtAt: d.round?.dealtAt.toISOString() ?? null,
    playerCount: d.phase === 'pre' ? d.players.length : d.cards.size,
    /** Bingo-Verwaltung: Link „Abhakungen verwalten“ */
    manage,
    /** Verwaltung ohne eigene Karte schaut nur zu */
    spectator,
    poolProblem: !spectator && !myCells && poolSize < BINGO_NEEDED ? `Im Feldpool sind für dich nur ${poolSize} passende Felder, für eine Karte braucht es ${BINGO_NEEDED}.` : null,
    card: myCells && d.phase !== 'pre'
      ? myCells.map((ref, i) => {
          const c = cellText(ref, d)
          const mark = mine.get(ref)
          return { i, ref, text: c.text, kind: c.kind, on: ref === BINGO_FREE || !!mark, mine: mark?.by === viewer.id, byAdmin: mark?.setBy != null && mark.setBy !== viewer.id, win: win.has(i), at: mark?.at.toISOString() ?? null }
        })
      : null,
    me: me ? { best: me.best, rank: me.rank, bingoAt: me.bingoAt?.toISOString() ?? null } : null,
    players: table.map(x => ({ id: x.memberId, callsign: x.callsign, best: x.best, rank: x.rank, bingoAt: x.bingoAt?.toISOString() ?? null, me: x.memberId === viewer.id })),
    waiting: d.phase === 'pre' ? d.players.map(id => ({ id, callsign: callsign(id), me: id === viewer.id })) : [],
    // Alle Abhakungen der Runde (wer was auf seiner Karte abgehakt hat); zählen nur für die eigene Karte
    feed: [...d.reports].reverse().filter(r => r.by == null || d.cards.has(r.by)).map(r => ({
      id: r.id,
      ref: r.ref,
      text: cellText(r.ref, d).text,
      by: callsign(r.by),
      auto: r.by == null,
      mine: r.by === viewer.id,
      setBy: r.setBy != null && r.setBy !== r.by ? setName(r.setBy) : null,
      at: r.at.toISOString(),
      bingoFor: winnerOf.get(r.id) ?? [],
    })),
  }
}

/* ── Abhaken ──────────────────────────────────────────────────────────────── */

async function liveRoundFor(db: Db, missionId: number, viewer: Actor, now: Date) {
  const st = await requireEnabled(db)
  const m = await loadMission(db, missionId)
  if (!m) throw new ServiceError('Mission nicht gefunden.', 404)
  if (bingoPhase(m, now) !== 'live') throw new ServiceError('Abgehakt wird nur, solange die Mission läuft.', 409)
  await ensureRound(db, m, st, now)
  const d = await loadRound(db, m, st, now)
  if (!d.cards.has(viewer.id)) throw new ServiceError('Du hast in dieser Runde keine Karte.', 403)
  return d
}

/** Nach einer Änderung: neue Bingos an alle Mitspieler mit Benachrichtigung (je Sieger einmal) */
async function announceWinners(db: Db, missionId: number, now: Date) {
  const m = await loadMission(db, missionId)
  if (!m) return
  const d = await loadRound(db, m, await loadBingoSettings(db), now)
  const winners = standings(d).filter(x => x.rank != null)
  if (!winners.length) return
  const to = [...d.cards.keys()].filter(id => d.opted.get(id)?.notify)
  for (const w of winners) {
    await notifyMembers(db, to, {
      title: w.rank === 1 ? `Bingo! ${w.callsign} hat als Erster eine Reihe voll` : `Bingo: ${w.callsign} ist auf Platz ${w.rank}`,
      body: `${m.title}: ${w.callsign} hat eine Reihe voll.`,
      link: `/portal/missionen/${m.id}?tab=bingo`,
      dedupeKey: `bingo:${m.id}:${w.memberId}`,
    }, now)
  }
}

/** Feld prüfen, das auf der Karte von `owner` abgehakt werden soll */
function checkMarkable(d: RoundData, owner: number, ref: string) {
  const r = parseBingoRef(ref)
  if (!r || r.kind === 'free') throw new ServiceError('Unbekanntes Feld.', 400)
  if (r.kind === 'auto') throw new ServiceError('Dieses Feld setzt das Portal selbst.', 400)
  if (!d.cards.get(owner)?.includes(ref)) throw new ServiceError('Dieses Feld steht nicht auf der Karte.', 409)
  if (!liveRef(ref, d)) throw new ServiceError('Dieses Feld ist nicht (mehr) im Spiel.', 409)
}

/** Feld auf der eigenen Karte abhaken; bei anderen bleibt es offen */
export async function reportEvent(db: Db, missionId: number, viewer: Actor, ref: string, now = new Date()) {
  const d = await liveRoundFor(db, missionId, viewer, now)
  checkMarkable(d, viewer.id, ref)
  if (d.reports.some(x => x.ref === ref && x.by === viewer.id)) throw new ServiceError('Schon abgehakt.', 409)
  try {
    await db.insert(s.bingoReport).values({ missionId, ref, reportedById: viewer.id, at: now })
  }
  catch (e) {
    if (isDuplicate(e)) throw new ServiceError('Schon abgehakt.', 409)
    throw e
  }
  await announceWinners(db, missionId, now)
  return bingoState(db, missionId, viewer, now)
}

/** Eigene Abhakung zurücknehmen */
export async function withdrawReport(db: Db, missionId: number, viewer: Actor, reportId: number, now = new Date()) {
  const d = await liveRoundFor(db, missionId, viewer, now)
  const r = d.reports.find(x => x.id === reportId)
  if (!r) throw new ServiceError('Abhakung nicht gefunden.', 404)
  if (r.by !== viewer.id) throw new ServiceError('Zurücknehmen kannst du nur deine eigenen Abhakungen.', 403)
  await db.delete(s.bingoReport).where(eq(s.bingoReport.id, reportId))
  return bingoState(db, missionId, viewer, now)
}

/* ── Verwaltung: Abhakungen aller (Seitenleiste im Reiter) ────────────────── */

async function managedRound(db: Db, missionId: number, viewer: BingoViewer, now: Date) {
  if (!canManageBingo(viewer)) throw new ServiceError('Nur für die Bingo-Verwaltung (Recht „Bingo verwalten“).', 403)
  const st = await requireEnabled(db)
  const m = await loadMission(db, missionId)
  if (!m) throw new ServiceError('Mission nicht gefunden.', 404)
  return loadRound(db, m, st, now)
}

/** Alle Karten der Runde mit Abhakungen, wer sie gesetzt hat und wann */
export async function bingoManageState(db: Db, missionId: number, viewer: BingoViewer, now = new Date()) {
  const d = await managedRound(db, missionId, viewer, now)
  const table = standings(d)
  const setName = await setterNames(db, d)
  return {
    missionId: d.m.id,
    phase: d.phase,
    /** Abhaken und Zurücknehmen geht ab Kartenausgabe, auch nach dem Ende (Endstand korrigieren) */
    editable: !!d.round,
    players: table.map((x) => {
      const cells = d.cards.get(x.memberId)!
      const marks = new Map(marksFor(d.valid, x.memberId).map(v => [v.ref, v]))
      const win = new Set(x.line ?? [])
      return {
        id: x.memberId,
        callsign: x.callsign,
        best: x.best,
        rank: x.rank,
        bingoAt: x.bingoAt?.toISOString() ?? null,
        marked: marks.size,
        cells: cells.map((ref, i) => {
          const c = cellText(ref, d)
          const mk = marks.get(ref)
          return {
            i,
            ref,
            text: c.text,
            kind: c.kind,
            on: ref === BINGO_FREE || !!mk,
            win: win.has(i),
            reportId: mk?.id ?? null,
            at: mk?.at.toISOString() ?? null,
            by: mk ? (mk.by == null ? 'Portal' : mk.setBy != null && mk.setBy !== mk.by ? `Verwaltung (${setName(mk.setBy)})` : 'selbst') : null,
          }
        }),
      }
    }),
  }
}

/**
 * Verwaltung hakt für eine Person ab (`on`) oder nimmt eine Abhakung zurück. Automatische Felder gelten für alle und
 * bleiben unberührt. Steht im Protokoll; Bingo und Plätze rechnen sich neu.
 */
export async function bingoManageMark(db: Db, missionId: number, viewer: BingoViewer, input: { memberId: number, ref: string, on: boolean }, now = new Date()) {
  const d = await managedRound(db, missionId, viewer, now)
  if (!d.round) throw new ServiceError('Die Karten sind noch nicht ausgeteilt.', 409)
  if (!d.cards.has(input.memberId)) throw new ServiceError('Diese Person hat in dieser Runde keine Karte.', 404)
  checkMarkable(d, input.memberId, input.ref)
  const existing = d.reports.find(x => x.ref === input.ref && x.by === input.memberId)
  if (input.on && !existing) {
    try {
      await db.insert(s.bingoReport).values({ missionId, ref: input.ref, reportedById: input.memberId, setById: viewer.id, at: now })
    }
    catch (e) {
      if (!isDuplicate(e)) throw e
    }
  }
  else if (!input.on && existing) {
    await db.delete(s.bingoReport).where(eq(s.bingoReport.id, existing.id))
  }
  else {
    return bingoManageState(db, missionId, viewer, now)
  }
  await db.insert(s.auditLog).values({
    actorId: viewer.id,
    action: input.on ? 'bingo.mark.set' : 'bingo.mark.remove',
    entity: 'mission',
    entityId: String(missionId),
    data: { memberId: input.memberId, ref: input.ref, text: cellText(input.ref, d).text },
  })
  if (d.phase === 'live') await announceWinners(db, missionId, now)
  return bingoManageState(db, missionId, viewer, now)
}

/* ── Konto: mitspielen, Felder über mich ──────────────────────────────────── */

export async function myBingo(db: Db, memberId: number) {
  const st = await loadBingoSettings(db)
  if (!st.enabled) return { enabled: false as const }
  const [me] = await db.select().from(s.bingoPlayer).where(eq(s.bingoPlayer.memberId, memberId))
  const about = await db.select({ id: s.bingoField.id, text: s.bingoField.text, by: s.member.callsign }).from(s.bingoField)
    .leftJoin(s.member, eq(s.member.id, s.bingoField.createdById))
    .where(eq(s.bingoField.subjectId, memberId)).orderBy(asc(s.bingoField.text))
  return {
    enabled: true as const,
    joined: !!me,
    notify: me?.notify ?? true,
    aboutMe: about.map(f => ({ id: f.id, text: f.text, by: f.by ?? 'ehemaliges Mitglied' })),
  }
}

export async function setMyBingo(db: Db, memberId: number, patch: { joined?: boolean, notify?: boolean }) {
  await requireEnabled(db)
  const [me] = await db.select().from(s.bingoPlayer).where(eq(s.bingoPlayer.memberId, memberId))
  const joined = patch.joined ?? !!me
  if (!joined) {
    await db.delete(s.bingoPlayer).where(eq(s.bingoPlayer.memberId, memberId))
  }
  else if (!me) {
    await db.insert(s.bingoPlayer).values({ memberId, notify: patch.notify ?? true })
  }
  else if (patch.notify !== undefined) {
    await db.update(s.bingoPlayer).set({ notify: patch.notify }).where(eq(s.bingoPlayer.memberId, memberId))
  }
  return myBingo(db, memberId)
}

/** Wer das Bingo verwaltet (Adminpanel › Bingo, Portal-Felder, fremde Felder löschen): Superuser oder Recht `bingo.manage` */
export type BingoViewer = Actor & { isSuperuser?: boolean, permissions?: readonly string[] }
export function canManageBingo(v: BingoViewer): boolean {
  return !!v.isSuperuser || !!v.permissions?.includes('bingo.manage')
}

/** Feldpool für Mitspieler (und Verwaltung im Adminpanel) */
export async function bingoPool(db: Db, viewer: BingoViewer) {
  const st = await requireEnabled(db)
  const opted = await optedIn(db)
  if (!opted.has(viewer.id) && !canManageBingo(viewer)) throw new ServiceError('Schalte Bingo erst unter Konto & Datenschutz an.', 403)
  const rows = await db.select({ id: s.bingoField.id, text: s.bingoField.text, subjectId: s.bingoField.subjectId, createdById: s.bingoField.createdById, by: s.member.callsign })
    .from(s.bingoField).leftJoin(s.member, eq(s.member.id, s.bingoField.createdById)).orderBy(asc(s.bingoField.text))
  const name = (id: number | null) => (id == null ? null : opted.get(id)?.callsign ?? null)
  return {
    fields: rows
      // Felder über Personen ohne Bingo sieht niemand (auch nicht die Verwaltung: sie sind ausgeblendet, nicht gelöscht)
      .filter(f => f.subjectId == null || opted.has(f.subjectId))
      .map(f => ({
        id: f.id,
        text: f.text,
        subject: name(f.subjectId),
        aboutMe: f.subjectId === viewer.id,
        by: f.createdById == null ? 'Portal' : f.by ?? 'ehemaliges Mitglied',
        subjectId: f.subjectId,
        // Bearbeiten nur Portal-Felder (im Adminpanel angelegt) und nur die Bingo-Verwaltung; eigene Felder löscht man und schlägt neu vor
        canEdit: canManageBingo(viewer) && f.createdById == null,
        canDelete: canManageBingo(viewer) || f.createdById === viewer.id || f.subjectId === viewer.id,
      })),
    auto: BINGO_AUTO.map(k => ({ key: k, ...BINGO_AUTO_LABEL[k], on: st.auto[k] })),
    people: [...opted.entries()].filter(([id]) => id !== viewer.id).map(([id, p]) => ({ id, callsign: p.callsign })).sort((a, b) => a.callsign.localeCompare(b.callsign, 'de')),
  }
}

/**
 * Feld vorschlagen (Mitspieler) oder im Adminpanel als Portal-Feld anlegen (`portal`, nur Bingo-Verwaltung, ohne Opt-in;
 * ohne Ersteller, damit es „Portal“ zeigt und bearbeitbar bleibt).
 */
export async function addBingoField(db: Db, viewer: BingoViewer, input: { text: string, subjectId: number | null, portal?: boolean }) {
  await requireEnabled(db)
  const opted = await optedIn(db)
  if (input.portal && !canManageBingo(viewer)) throw new ServiceError('Portal-Felder legt nur die Bingo-Verwaltung im Adminpanel an.', 403)
  if (!input.portal && !opted.has(viewer.id)) throw new ServiceError('Felder vorschlagen kann, wer Bingo angeschaltet hat.', 403)
  if (input.subjectId != null && !opted.has(input.subjectId)) throw new ServiceError('Über diese Person gibt es keine Felder: Sie spielt nicht mit.', 409)
  const existing = (await db.select({ text: s.bingoField.text }).from(s.bingoField)).map(r => r.text)
  const problem = bingoFieldProblem(input.text, existing)
  if (problem) throw new ServiceError(problem, 400)
  const text = input.text.trim().replace(/\s+/g, ' ')
  const [res] = await db.insert(s.bingoField).values({ text, subjectId: input.subjectId, createdById: input.portal ? null : viewer.id })
  if (input.portal) {
    await db.insert(s.auditLog).values({ actorId: viewer.id, action: 'bingo.field.create', entity: 'bingo_field', entityId: String(res.insertId), data: { text } })
  }
  return { id: res.insertId }
}

/** Steht das Feld auf einer Karte einer laufenden (ausgeteilten, nicht abgeschlossenen) Runde? */
async function inRunningRound(db: Db, ref: string) {
  const open = await db.select({ id: s.bingoRound.missionId }).from(s.bingoRound).where(isNull(s.bingoRound.finishedAt))
  if (!open.length) return false
  const cards = await db.select({ cells: s.bingoCard.cells }).from(s.bingoCard).where(inArray(s.bingoCard.missionId, open.map(r => r.id)))
  return cards.some(c => c.cells.includes(ref))
}

/**
 * Portal-Feld bearbeiten (Text und Person): nur die Bingo-Verwaltung im Adminpanel. Felder von Mitgliedern sind nicht
 * bearbeitbar (löschen und neu vorschlagen). Steht das Feld auf einer Karte einer laufenden Runde, ist es bis
 * zum Rundenende gesperrt, damit sich Meldungen nicht nachträglich ändern.
 */
export async function updateBingoField(db: Db, viewer: BingoViewer, id: number, input: { text: string, subjectId: number | null }) {
  await requireEnabled(db)
  const [f] = await db.select().from(s.bingoField).where(eq(s.bingoField.id, id))
  if (!f) throw new ServiceError('Feld nicht gefunden.', 404)
  if (!canManageBingo(viewer)) throw new ServiceError('Felder bearbeitet nur die Bingo-Verwaltung im Adminpanel.', 403)
  if (f.createdById != null) throw new ServiceError('Felder von Mitgliedern lassen sich nicht bearbeiten: löschen und neu vorschlagen.', 409)
  if (input.subjectId != null && input.subjectId !== f.subjectId && !(await optedIn(db)).has(input.subjectId)) {
    throw new ServiceError('Über diese Person gibt es keine Felder: Sie spielt nicht mit.', 409)
  }
  const others = (await db.select({ id: s.bingoField.id, text: s.bingoField.text }).from(s.bingoField)).filter(r => r.id !== id).map(r => r.text)
  const problem = bingoFieldProblem(input.text, others)
  if (problem) throw new ServiceError(problem, 400)
  const text = input.text.trim().replace(/\s+/g, ' ')
  if (text === f.text && input.subjectId === f.subjectId) return { ok: true }
  if (await inRunningRound(db, fieldRef(id))) throw new ServiceError('Das Feld liegt in einer laufenden Runde auf einer Karte. Bearbeiten geht wieder, wenn die Runde vorbei ist.', 409)
  await db.update(s.bingoField).set({ text, subjectId: input.subjectId }).where(eq(s.bingoField.id, id))
  await db.insert(s.auditLog).values({ actorId: viewer.id, action: 'bingo.field.update', entity: 'bingo_field', entityId: String(id), data: { before: f.text, after: text } })
  return { ok: true }
}

export async function deleteBingoField(db: Db, viewer: BingoViewer, id: number) {
  await requireEnabled(db)
  const [f] = await db.select().from(s.bingoField).where(eq(s.bingoField.id, id))
  if (!f) throw new ServiceError('Feld nicht gefunden.', 404)
  if (!canManageBingo(viewer) && f.createdById !== viewer.id && f.subjectId !== viewer.id) throw new ServiceError('Löschen dürfen, wer es vorgeschlagen hat, wer genannt ist, und die Bingo-Verwaltung.', 403)
  await db.delete(s.bingoField).where(eq(s.bingoField.id, id))
  await db.delete(s.bingoReport).where(eq(s.bingoReport.ref, fieldRef(id)))
  if (canManageBingo(viewer) && f.createdById !== viewer.id && f.subjectId !== viewer.id) {
    await db.insert(s.auditLog).values({ actorId: viewer.id, action: 'bingo.field.delete', entity: 'bingo_field', entityId: String(id), data: {} })
  }
  return { ok: true }
}

/* ── Adminpanel ───────────────────────────────────────────────────────────── */

export async function bingoAdmin(db: Db) {
  const st = await loadBingoSettings(db)
  const [players, fields, rounds] = await Promise.all([
    db.select({ id: s.bingoPlayer.memberId }).from(s.bingoPlayer),
    db.select({ id: s.bingoField.id }).from(s.bingoField),
    db.select({ id: s.bingoRound.missionId }).from(s.bingoRound),
  ])
  return { settings: st, autoLabels: BINGO_AUTO_LABEL, counts: { players: players.length, fields: fields.length, rounds: rounds.length } }
}

/* ── Minutentakt ──────────────────────────────────────────────────────────── */

/** Platzhalter der Vorlage „Bingo: Ergebnis“ */
function resultVars(m: MissionRow, table: Standing[], events: number, siteUrl: string): Record<string, string> {
  const winners = table.filter(x => x.rank != null).slice(0, 3)
  const time = (d: Date | null) => (d ? new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit' }).format(d) : '')
  return {
    titel: m.title,
    sieger: winners.length ? winners.map(w => `${w.rank}. **${w.callsign}** (${time(w.bingoAt)} Uhr)`).join(' · ') : 'Kein Bingo diesmal.',
    ereignisse: String(events),
    mitspieler: String(table.length),
    link: siteUrl ? `${siteUrl.replace(/\/+$/, '')}/portal/missionen/${m.id}?tab=bingo` : '',
  }
}

/**
 * Jede Minute: Karten zum Beginn austeilen, automatische Felder prüfen, beendete Runden abschließen und
 * (falls unter Verbindungen → Discord eingeschaltet) das Ergebnis posten.
 */
export async function runBingoTick(db: Db, siteUrl: string, now = new Date()) {
  const st = await loadBingoSettings(db)
  /** changed: Missionen, deren Runde ausgeteilt oder abgeschlossen wurde (Live-Aktualisierung des Reiters) */
  const res = { dealt: 0, finished: 0, posted: 0, changed: [] as number[] }
  if (!st.enabled) return res
  const recent = await db.select({ id: s.mission.id }).from(s.mission).where(and(
    inArray(s.mission.status, ['published', 'ended']), lte(s.mission.startsAt, now),
    or(isNull(s.mission.closedAt), gte(s.mission.closedAt, new Date(now.getTime() - 6 * HOUR))),
  ))
  const open = await db.select({ id: s.bingoRound.missionId }).from(s.bingoRound).where(isNull(s.bingoRound.finishedAt))
  const ids = [...new Set([...recent, ...open].map(r => r.id))]
  if (!ids.length) return res
  const discord = await loadStoredSettings(db)
  const tpl = await messageConfig(db, 'mission.bingo')
  for (const id of ids) {
    const m = await loadMission(db, id)
    if (!m) continue
    const phase = bingoPhase(m, now)
    if (phase === 'off') {
      await db.update(s.bingoRound).set({ finishedAt: now }).where(and(eq(s.bingoRound.missionId, id), isNull(s.bingoRound.finishedAt)))
      continue
    }
    const had = (await db.select({ id: s.bingoRound.missionId }).from(s.bingoRound).where(eq(s.bingoRound.missionId, id))).length
    await ensureRound(db, m, st, now)
    if (!had && phase === 'live') {
      res.dealt++
      res.changed.push(id)
    }
    await autoReports(db, m, st, now)
    if (phase !== 'over') continue
    const d = await loadRound(db, m, st, now)
    if (!d.round || d.round.finishedAt) continue
    const [upd] = await db.update(s.bingoRound).set({ finishedAt: now }).where(and(eq(s.bingoRound.missionId, id), isNull(s.bingoRound.finishedAt)))
    if (!upd.affectedRows) continue
    res.finished++
    res.changed.push(id)
    await announceWinners(db, id, now)
    const target = discord.bingo
    const channelId = tpl?.channelId || target.channelId
    if (discord.enabled && tpl && channelId && d.cards.size) {
      await enqueuePost(db, { target: 'channel', channelId, message: buildMessage(tpl, resultVars(m, standings(d), d.valid.length, siteUrl), { pingRoleId: target.pingRoleId || undefined }) }, now)
      await db.update(s.bingoRound).set({ postedAt: now }).where(eq(s.bingoRound.missionId, id))
      res.posted++
    }
  }
  return res
}
