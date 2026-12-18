/**
 * Ansichten für 02 Missionen: Liste (anstehend, wartend, vergangen) und Einsatzseite einer Mission aus Sicht
 * eines Mitglieds (Slot-Kacheln mit Zustand und möglicher Aktion, Rückmeldungen, Genehmigung, Protokolle).
 */
import { and, asc, count, desc, eq, gte, inArray, isNull, like, loadSlotList, max, or, schema as s } from '@eudef/db'
import {
  abortHoursFor, abortHoursLabel, autoCloseAt, missionClosed, missionRunning, briefingVars, mapForViewer, canEndEarly, BUDDY_TEAMS, conditionLabel, drillLiable, EVENT_TYPES, type EventType, eventTypeLabel, firmness, groupCategory, groupShortName,
  hasUnlock, hoursText, lockReason, normalizeSchedule, openPlaceholders, scheduleTimes, plannedHours, radioNets, resolvePlaceholders, SIDES,
  slotGate, slotKey, slotsLocked, toBerlin, UNLOCK_LABELS, UNLOCK_SHORT, type UnlockCode, upsPassed, varMap,
  defaultDevice, type GroupDef, hasRadio, isZeusGroup, type ListRadio, normalizeListRadio, parseSlotKey, radioConflicts, radioPlan, type RadioDevice,
  type RadioPlanNet, reportsToOf, slotRadioCard, slotRadioRole, missionGameserver,
} from '@eudef/domain'
import {
  buildSlotting, canEditParticipation, canManageMission, lastRejection, loadMaster, loadMissionState, loadUnlockInfo, type MissionState, missionPending, signupOf,
} from './mission-data.ts'
import { activeCalcRules } from './calc-rules.ts'
import { leadGroupsOf, loadRadioDevices } from './radio.ts'
import { missionSkillsOf } from './skilltree-missions.ts'
import { bingoTabVisible } from './bingo.ts'
import { listAttachments } from './briefing-attachments.ts'
import { blockViewerOf, briefingForViewer } from './briefing-visibility.ts'
import { loadPublishedLanding } from './landing.ts'
import { freezeMissionArms } from './briefing-arms.ts'
import { listVehicles } from './catalog-vehicles.ts'
import { guestSettings } from './public-mission.ts'
import { missionImage } from './mission-cover.ts'
import { listGameservers, missionServerView } from './gameservers.ts'
import { loadMissionSettings } from './mission-settings.ts'
import { type Db, insigniaOf, loadRanks } from './people.ts'
import { gateText, sanctionGateInput } from './sanctions.ts'

/** Zeitpunkt einer Slot-Sperre (Wartezeit, Event-Sperre) als „TT.MM.JJJJ hh:mm“ */
function gateDate(d: Date) {
  const t = toBerlin(d)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${p(t.day)}.${p(t.month)}.${t.year} ${p(t.hour)}:${p(t.minute)}`
}

export interface ViewerInfo {
  memberId: number
  permissions: readonly string[]
  isSuperuser?: boolean
}

const typeColor = (t: string) => EVENT_TYPES.find(x => x.key === t)?.color ?? '#7C8595'

/* ------------------------------------------------------------------ Liste */

export async function missionList(db: Db, v: ViewerInfo, now = new Date()) {
  const approver = v.permissions.includes('mission.approve')
  const manager = v.permissions.includes('mission.manage')
  const rows = await db.select({
    id: s.mission.id,
    eventNo: s.mission.eventNo,
    type: s.mission.type,
    status: s.mission.status,
    title: s.mission.title,
    startsAt: s.mission.startsAt,
    endsAt: s.mission.endsAt,
    closedAt: s.mission.closedAt,
    mapName: s.mission.mapName,
    map: s.catalogMap.name,
    biome: s.catalogMap.biome,
    image: s.catalogMap.image,
    coverUploadId: s.mission.coverUploadId,
    createdById: s.mission.createdById,
    modsetVersion: s.mission.modsetVersion,
    gameServerId: s.mission.gameServerId,
    signupOpensAt: s.mission.signupOpensAt,
  }).from(s.mission).leftJoin(s.catalogMap, eq(s.catalogMap.id, s.mission.mapId))
    // Vorbei und ohne AAR bleiben veröffentlichte Missionen sichtbar, bis der AAR steht (MI-05)
    .where(or(eq(s.mission.status, 'published'), and(gte(s.mission.endsAt, new Date(now.getTime() - 7 * 864e5)), inArray(s.mission.status, ['pending_approval', 'rejected']))))
    .orderBy(asc(s.mission.startsAt))
  const visible = rows.filter(r => r.status === 'published'
    || (r.status === 'pending_approval' && (approver || manager || r.createdById === v.memberId))
    || (r.status === 'rejected' && (manager || r.createdById === v.memberId)))
  const master = await loadMaster(db)
  const servers = await listGameservers(db)
  const cards = []
  for (const r of visible) {
    const st = await loadMissionState(db, r.id)
    // Gleichzeitig gelöscht: auslassen statt 500
    if (!st) continue
    const ps = missionPending(st, master)
    const sl = await buildSlotting(db, st, master, [], now)
    const zeus = st.zeusIds.length ? (await db.select({ c: s.member.callsign }).from(s.member).where(eq(s.member.id, st.zeusIds[0]!)))[0]?.c ?? '' : ''
    const rej = r.status === 'rejected' ? await lastRejection(db, r.id) : null
    const myKey = Object.entries(st.assignment).find(([, m]) => m === v.memberId)?.[0]
    const myGroup = myKey ? st.groups.find(g => g.key === myKey.slice(0, myKey.lastIndexOf(':'))) : undefined
    const myDef = myKey && myGroup ? myGroup.slots[Number(myKey.slice(myKey.lastIndexOf(':') + 1))] : undefined
    const confirmed = st.dlcIds.length
      ? new Set((await db.select({ dlcId: s.dlcConfirmation.dlcId }).from(s.dlcConfirmation)
          .where(and(eq(s.dlcConfirmation.missionId, r.id), eq(s.dlcConfirmation.memberId, v.memberId)))).map(x => x.dlcId))
      : new Set<number>()
    cards.push({
      id: r.id,
      eventNo: r.eventNo,
      type: r.type,
      typeLabel: eventTypeLabel(r.type),
      typeColor: typeColor(r.type),
      status: r.status,
      title: r.title,
      startsAt: r.startsAt,
      endsAt: r.endsAt,
      /** Abgeschlossen seit (Leitung oder automatisch); null = läuft bzw. noch nicht begonnen */
      closedAt: r.closedAt,
      running: missionRunning(r, now),
      map: r.map ?? r.mapName,
      biome: r.biome ?? '',
      /** Eigenes Missionsbild (WUN-44) vor Kartenbild */
      image: missionImage(r.id, r.coverUploadId, r.image),
      zeus,
      slots: { filled: sl.ev.filled, total: sl.ev.filled + sl.ev.free },
      mine: !!myKey,
      /** Eigener Slot als „Gruppe – Rolle“ (Dashboard „Dein Anmeldestatus“) */
      mySlot: myGroup && myDef ? `${groupShortName(myGroup.name)} – ${master.roleName(myDef.roleId)}` : '',
      signup: signupOf(st, v.memberId),
      /** Pflicht-DLCs der Mission, die die Person noch nicht bestätigt hat (Dashboard fragt vor dem „Ja“) */
      missingDlcs: st.dlcIds.filter(d => !confirmed.has(d)).map(d => master.dlcs.get(d) ?? 'DLC'),
      pending: r.status === 'pending_approval' || ps.pending,
      /** Mission beendet, AAR noch nicht veröffentlicht (MI-05) */
      aarPending: r.status === 'published' && missionClosed(r, now),
      /** Modset-Version der Mission, leer = die aktuelle (Dashboard „Bereitschaft“) */
      modsetVersion: r.modsetVersion,
      /** Arma-3-Server (Name und Adresse, ohne Passwort; das steht auf der Missionsseite) */
      server: (() => {
        const g = missionGameserver(servers, r.gameServerId)
        return g ? { name: g.name, address: `${g.host}:${g.gamePort}` } : null
      })(),
      /** Anmeldung öffnet (Dashboard „Fristen“), null = sofort offen */
      signupOpensAt: r.signupOpensAt,
      rejection: rej ? { reason: rej.reason, by: rej.by ?? '', at: rej.at } : null,
    })
  }
  const past = await pastOperations(db, { limit: PAST_PAGE })
  return {
    upcoming: cards.filter(c => c.status === 'published'),
    waiting: cards.filter(c => c.status !== 'published'),
    past: past.items,
    pastTotal: past.total,
    canCreate: v.permissions.includes('mission.create'),
  }
}

/** Seitengröße der Liste „Vergangene Einsätze & AAR“ */
export const PAST_PAGE = 30

/**
 * Vergangene Einsätze (Events mit AAR), neueste zuerst, seitenweise. `q` sucht in Titel, Karte, Event-Nummer und
 * Hauptzeus. `total` zählt alle Treffer, damit die Liste „x von y“ zeigen und weiter nachladen kann.
 */
export async function pastOperations(db: Db, opts: { offset?: number, limit?: number, q?: string } = {}) {
  const offset = Math.max(0, Math.floor(opts.offset ?? 0))
  const limit = Math.min(200, Math.max(1, Math.floor(opts.limit ?? PAST_PAGE)))
  const q = (opts.q ?? '').trim().slice(0, 100)
  let where
  if (q) {
    const pat = `%${q.replace(/[\\%_]/g, m => `\\${m}`)}%`
    const no = /^#?(\d{1,9})$/.exec(q)
    const zeusHit = db.select({ id: s.operationZeus.operationId }).from(s.operationZeus)
      .leftJoin(s.member, eq(s.member.id, s.operationZeus.memberId))
      .where(and(eq(s.operationZeus.position, 1), or(like(s.operationZeus.displayName, pat), like(s.member.callsign, pat))))
    where = or(
      like(s.operation.title, pat),
      like(s.operation.mapName, pat),
      inArray(s.operation.id, zeusHit),
      ...(no ? [eq(s.operation.eventNo, Number(no[1]))] : []),
    )
  }
  const [{ total } = { total: 0 }] = await db.select({ total: count() }).from(s.operation).where(where)
  const rows = await db.select({
    id: s.operation.id,
    /** Mission aus dem Portal; null = importierter Einsatz (lässt sich nicht als Entwurf kopieren) */
    missionId: s.operation.missionId,
    // Aggregiert wegen GROUP BY (je Einsatz höchstens eine Mission)
    coverUploadId: max(s.mission.coverUploadId),
    eventNo: s.operation.eventNo,
    type: s.operation.type,
    title: s.operation.title,
    date: s.operation.date,
    map: s.operation.mapName,
    participants: count(s.participation.memberId),
  }).from(s.operation).leftJoin(s.participation, eq(s.participation.operationId, s.operation.id))
    .leftJoin(s.mission, eq(s.mission.id, s.operation.missionId))
    .where(where)
    .groupBy(s.operation.id).orderBy(desc(s.operation.date), desc(s.operation.id)).limit(limit).offset(offset)
  const zeus = rows.length
    ? await db.select({ operationId: s.operationZeus.operationId, name: s.operationZeus.displayName, callsign: s.member.callsign })
        .from(s.operationZeus).leftJoin(s.member, eq(s.member.id, s.operationZeus.memberId))
        .where(and(inArray(s.operationZeus.operationId, rows.map(p => p.id)), eq(s.operationZeus.position, 1)))
    : []
  const maps = rows.length
    ? new Map((await db.select({ name: s.catalogMap.name, biome: s.catalogMap.biome, image: s.catalogMap.image }).from(s.catalogMap)
        .where(inArray(s.catalogMap.name, [...new Set(rows.map(p => p.map))]))).map(m => [m.name, m]))
    : new Map<string, { biome: string | null, image: string | null }>()
  return {
    total: Number(total),
    items: rows.map((p) => {
      const z = zeus.find(x => x.operationId === p.id)
      return {
        ...p,
        typeLabel: eventTypeLabel(p.type),
        typeColor: typeColor(p.type),
        biome: maps.get(p.map)?.biome ?? '',
        image: p.missionId ? missionImage(p.missionId, p.coverUploadId, maps.get(p.map)?.image) : maps.get(p.map)?.image ?? null,
        zeus: z?.callsign ?? z?.name ?? '',
      }
    }),
  }
}

/* ------------------------------------------------------------------ Einsatzseite */

const FIRM_CHIP = (code: UnlockCode, ups: number) => {
  const f = firmness(code, ups)
  if (code === 'X') return { chip: '✓ FEST', tone: 'ok' as const, fest: true, info: 'Slot freigeschaltet – fest, niemand kann überschreiben.', prio: f.prio }
  if (code === '1' || code === '2') {
    const up = code === '1' ? '1st UP' : '2nd UP'
    return f.fest
      ? { chip: `✓ FEST · ${up}`, tone: 'ok' as const, fest: true, info: `Freigabe ab ${up} – mit dem ${up} fest.`, prio: f.prio }
      : { chip: `FEST AB ${up}`, tone: 'pending' as const, fest: false, info: `Vorläufig – fest ab ${up}. Bis dahin kann übernehmen, wer schon fest wäre.`, prio: f.prio }
  }
  return { chip: 'OHNE FREIGABE', tone: 'danger' as const, fest: false, info: 'Für diesen Slot nicht freigeschaltet. Jeder mit Freigabe kann übernehmen – fest nur, wenn der Zeus einteilt.', prio: f.prio }
}

export type SlotTileState = 'free' | 'taken' | 'lock'

export async function missionPage(db: Db, missionId: number, v: ViewerInfo, now = new Date()) {
  const [master, calc] = await Promise.all([loadMaster(db), activeCalcRules(db)])
  const st = await loadMissionState(db, missionId)
  if (!st) return null
  const manage = canManageMission(st, v)
  const approver = v.permissions.includes('mission.approve')
  if (st.m.status !== 'published' && st.m.status !== 'ended' && !(manage || approver || st.m.createdById === v.memberId)) return null

  const ps = missionPending(st, master)
  const pending = st.m.status === 'pending_approval' || ps.pending
  const sanc = await sanctionGateInput(db, v.memberId, st.m, master)
  const missionSettings = await loadMissionSettings(db)
  const slotsClosed = slotsLocked(st.m, now, missionSettings)
  const gate = slotGate({ now, opensAt: st.m.signupOpensAt, publishedAt: st.m.publishedAt, pendingApproval: pending, banUntil: sanc.banUntil ?? null, waitHours: sanc.waitHours, waitSrc: sanc.waitSrc, running: slotsClosed })
  if (gate.why === 'ban') gate.src = sanc.banSrc
  if (st.m.status !== 'published' && gate.ok) Object.assign(gate, { ok: false, why: 'pending' })
  const ups = upsPassed(st.ups, now)
  const sl = await buildSlotting(db, st, master, [v.memberId], now)
  const codeOf = sl.input.codeOf
  const hours = plannedHours(st.m.startsAt, st.m.endsAt)
  const noHours = st.m.type === 'off_duty' || st.m.type === 'training'

  // Personen, Ränge
  const memberIds = new Set<number>([...Object.values(st.assignment), ...st.signups.keys(), ...st.zeusIds, ...(st.m.builderId ? [st.m.builderId] : []), ...(st.m.createdById ? [st.m.createdById] : []), ...(st.m.changedById ? [st.m.changedById] : []), ...(st.m.approvalNoteById ? [st.m.approvalNoteById] : [])])
  for (const g of st.groups) for (const x of g.slots) if (x.fixedMemberId) memberIds.add(x.fixedMemberId)
  const ranks = await loadRanks(db)
  const people = memberIds.size
    ? await db.select({ id: s.member.id, callsign: s.member.callsign, rankId: s.member.rankId, exempt: s.career.exemptFromDrills })
        .from(s.member).leftJoin(s.career, eq(s.career.id, s.member.careerId)).where(inArray(s.member.id, [...memberIds]))
    : []
  const person = new Map(people.map((p) => {
    const r = p.rankId ? ranks.byId.get(p.rankId) : null
    return [p.id, { id: p.id, callsign: p.callsign, rank: r ? r.abbr : '', insignia: r ? insigniaOf(r) : null, exempt: !!p.exempt }]
  }))
  const nameOf = (id: number | null | undefined) => (id ? person.get(id)?.callsign ?? 'Ehemaliges Mitglied' : '')
  const [me] = await db.select({ exempt: s.career.exemptFromDrills }).from(s.member).leftJoin(s.career, eq(s.career.id, s.member.careerId)).where(eq(s.member.id, v.memberId))

  const confirmedDlcs = new Set((await db.select({ dlcId: s.dlcConfirmation.dlcId }).from(s.dlcConfirmation)
    .where(and(eq(s.dlcConfirmation.missionId, missionId), eq(s.dlcConfirmation.memberId, v.memberId)))).map(x => x.dlcId))
  const dlcName = (id: number) => master.dlcs.get(id) ?? 'DLC'
  const missionDlcMissing = st.dlcIds.filter(d => !confirmedDlcs.has(d))

  const zeusConfirmed = new Set(st.assignments.filter(a => a.zeusConfirmed).map(a => a.key))
  /** Freigabe-Marke (tatsächliche Stufe des Inhabers) und „M“ (nicht selbst eingetragen) in der Kachel, WUN-72 */
  const unlockInfo = await loadUnlockInfo(db, master, Object.values(st.assignment), { at: st.m.startsAt })
  const byOther = new Set(st.assignments.filter(a => a.byOther).map(a => a.key))
  const mySignup = signupOf(st, v.memberId)
  const myKey = sl.slotOf(v.memberId)
  const canSlot = gate.ok && st.m.status === 'published' && mySignup !== 'reserve'
  let fest = 0
  const condLost: string[] = []
  /** Hinweise der Slot-Rotation für den Betrachter */
  const rotationNotes = new Set<string>()

  const groups = st.groups.map((g) => {
    const slots = g.slots.map((x, i) => {
      const key = slotKey(g.key, i)
      const state = sl.state(key)!
      const occ = state.occupant
      const guest = state.guest
      const holderCode = occ !== null ? codeOf(occ, x.roleId) : '-'
      const myCode = codeOf(v.memberId, x.roleId)
      const holder = occ === null
        ? guest !== null ? { chip: 'GAST', tone: 'ok' as const, fest: true, info: 'Gast ohne Mitgliedskonto – vom Zeus eingetragen.' } : null
        : x.fixedMemberId === occ
          ? { chip: '✓ FESTER SLOT', tone: 'ok' as const, fest: true, info: 'Fest vergebener Slot – kann nicht überschrieben werden.' }
          : zeusConfirmed.has(key)
            ? { chip: '✓ ZEUS-SLOT', tone: 'ok' as const, fest: true, info: 'Vom Zeus eingeteilt – fest.' }
            : state.holder?.kind === 'rotation'
              ? { chip: 'VORLÄUFIG · ROTATION', tone: 'pending' as const, fest: false, info: `Slot-Rotation: ${nameOf(occ)} sitzt hier nur vorläufig – wer eine feste Freigabe hat, kann übernehmen.`, prio: 1 }
              : FIRM_CHIP(holderCode, ups)
      if (holder?.fest) fest++
      const label = `${groupShortName(g.name)} – ${master.roleName(x.roleId)}`
      if (state.conditionLost) condLost.push(`${label}: ${nameOf(occ)} bleibt eingetragen, Bedingung „${conditionLabel(x.condition, st.groups, master.roleName)}“ ist nicht mehr erfüllt.`)
      const resOther = state.reserved && x.fixedMemberId !== v.memberId
      const locked = occ === null && guest === null && !state.open && !state.reserved
      const join = canSlot && occ === null ? sl.canJoin(v.memberId, key) : null
      const take = canSlot && occ !== null && occ !== v.memberId ? sl.canTakeOver(v.memberId, key) : null
      const action: 'leave' | 'take' | 'join' | null = occ === v.memberId && st.m.status === 'published' && !slotsClosed ? 'leave' : take?.ok ? 'take' : join?.ok ? 'join' : null
      const rot = sl.input.rotation?.(v.memberId, key) ?? null
      if (rot && occ !== v.memberId) rotationNotes.add(rot.text)
      const rotBlocks = !!rot && (rot.block || !!rot.waitUntil)
      const my = rotBlocks
        ? { label: rot.block ? 'ROTATION · GESPERRT' : `ROTATION · AB ${gateDate(rot.waitUntil!).slice(0, 6)} ${gateDate(rot.waitUntil!).slice(-5)}`, tone: 'muted' as const }
        : hasUnlock(myCode)
          ? firmness(myCode, ups).fest ? { label: 'FREIGEGEBEN', tone: 'ok' as const } : { label: myCode === '1' ? 'AB 1st UP' : 'AB 2nd UP', tone: 'pending' as const }
          : myCode === 'N' ? { label: 'GESPERRT', tone: 'muted' as const } : { label: 'OHNE FREIGABE', tone: 'danger' as const }
      const needDlcs = [...new Set([...st.dlcIds, ...x.dlcIds])].filter(d => !confirmedDlcs.has(d)).map(dlcName)
      const bt = x.buddyTeam ? BUDDY_TEAMS.find(b => b.n === x.buddyTeam) ?? null : null
      return {
        key,
        id: x.id!,
        index: i,
        roleId: x.roleId,
        role: master.roleName(x.roleId),
        areaId: x.areaId,
        squadKey: x.squadKey,
        note: x.note,
        condition: x.condition,
        fixedMemberId: x.fixedMemberId,
        buddyTeam: bt ? { n: bt.n, label: bt.name, color: bt.color } : null,
        dlcIds: x.dlcIds,
        dlcs: x.dlcIds.map(dlcName),
        hours: noHours ? '' : hoursText(master.areas, x.areaId, hours, calc.hours.distribute),
        state: (occ !== null || guest !== null ? 'taken' : locked || resOther ? 'lock' : 'free') as SlotTileState,
        sub: locked ? lockReason(g, i, st.groups, master.roleName) : resOther ? `reserviert für ${nameOf(x.fixedMemberId)}` : '',
        occupant: occ !== null
          ? person.get(occ) ?? { id: occ, callsign: 'Ehemaliges Mitglied', rank: '', insignia: null, exempt: false }
          : guest !== null ? { id: 0, callsign: guest, rank: '', insignia: null, exempt: false } : null,
        /** Gast (kein Mitglied) auf dem Slot */
        guest: guest !== null,
        mine: occ === v.memberId,
        holder,
        noUnlock: occ !== null && !holder?.fest && !hasUnlock(holderCode),
        mark: occ !== null ? { ...unlockInfo(occ, x.roleId), zeus: byOther.has(key) } : null,
        conditionLost: state.conditionLost,
        myUnlock: my,
        action,
        needDlcs,
        label,
        zeusConfirmable: manage && occ !== null && !!holder && !holder.fest && FIRM_CHIP(holderCode, ups).prio === 0,
      }
    })
    const filled = slots.filter(x => x.occupant).length
    return {
      id: g.id!,
      key: g.key,
      name: g.name,
      short: groupShortName(g.name),
      kind: g.kind,
      side: g.side,
      sideColor: SIDES.find(x => x.value === g.side)?.color ?? '',
      mode: g.mode,
      isOpen: g.isOpen,
      note: g.note,
      category: groupCategory(g),
      squads: g.squads,
      filled,
      total: slots.length,
      takeable: slots.filter(x => x.action === 'take').length,
      slots,
    }
  // Ausgeschaltete Gruppen gehören nicht zur Mission (Besetzung wird beim Ausschalten ausgetragen); falls Altdaten dort noch jemanden führen, bleibt die Gruppe sichtbar
  }).filter(g => g.mode !== 'off' || g.filled > 0)

  // Rückmeldungen
  const signups = [...st.signups.entries()].map(([id, x]) => ({ id, status: x.status, comment: x.comment }))
  for (const id of st.onLeave) if (!st.signups.has(id)) signups.push({ id, status: 'leave', comment: '' })
  const slotLabelOf = new Map(Object.entries(st.assignment).map(([k, m]) => {
    const g = st.groups.find(x => x.key === k.slice(0, k.lastIndexOf(':')))!
    return [m, `${groupShortName(g.name)} – ${master.roleName(g.slots[Number(k.slice(k.lastIndexOf(':') + 1))]!.roleId)}`]
  }))
  for (const m of Object.values(st.assignment)) if (!signups.some(x => x.id === m)) signups.push({ id: m, status: 'yes', comment: '' })
  const absences = await db.select().from(s.drillAbsenceRequest).where(eq(s.drillAbsenceRequest.missionId, missionId))
  const seeReasons = v.permissions.includes('signup.offConfirm') || manage
  const participants = signups.map((x) => {
    const p = person.get(x.id)
    const abs = absences.find(a => a.memberId === x.id)
    const liable = drillLiable(st.m.type, !!p?.exempt)
    const hideComment = st.m.type === 'drill' && x.status === 'no' && liable && !seeReasons && x.id !== v.memberId
    return {
      id: x.id,
      callsign: nameOf(x.id),
      status: x.status,
      comment: hideComment ? '' : x.comment,
      slot: slotLabelOf.get(x.id) ?? '',
      absence: abs ? { status: abs.status, reason: seeReasons || x.id === v.memberId ? abs.reason : '', decisionReason: abs.decisionReason } : null,
      noReason: st.m.type === 'drill' && liable && x.status === 'no' && !x.comment.trim(),
    }
  }).sort((a, b) => ['yes', 'later', 'reserve', 'no', 'leave'].indexOf(a.status) - ['yes', 'later', 'reserve', 'no', 'leave'].indexOf(b.status) || a.callsign.localeCompare(b.callsign))

  // Protokolle
  const slotLog = await db.select().from(s.slotLog).where(eq(s.slotLog.missionId, missionId)).orderBy(desc(s.slotLog.id)).limit(100)
  const mlog = await db.select().from(s.missionLog).where(eq(s.missionLog.missionId, missionId)).orderBy(desc(s.missionLog.id)).limit(50)
  const extra = [...new Set([...slotLog.flatMap(l => [l.memberId, l.previousMemberId, l.actorId]), ...mlog.map(l => l.actorId)].filter((x): x is number => !!x && !person.has(x)))]
  if (extra.length) for (const r of await db.select({ id: s.member.id, callsign: s.member.callsign }).from(s.member).where(inArray(s.member.id, extra))) person.set(r.id, { id: r.id, callsign: r.callsign, rank: '', insignia: null, exempt: false })
  const logText = (l: typeof slotLog[number]) => {
    const who = nameOf(l.memberId)
    const by = nameOf(l.actorId)
    switch (l.action) {
      case 'take': return `${who} hat sich auf ${l.label} eingetragen.`
      case 'no_unlock': return `${who} hat sich ohne Freigabe auf ${l.label} eingetragen.`
      case 'leave': return `${who} hat sich von ${l.label} ausgetragen.`
      case 'take_over': return `${who} hat ${nameOf(l.previousMemberId)} auf ${l.label} überschrieben.`
      case 'displaced': return `${who} wurde von ${l.label} verdrängt.`
      case 'zeus_assign': return `Zeus ${by} hat ${who} auf ${l.label} eingeteilt${l.previousMemberId ? ` (vorher ${nameOf(l.previousMemberId)})` : ''}.`
      case 'zeus_confirm': return `Zeus ${by} hat ${who} auf ${l.label} bestätigt – jetzt fest.`
      case 'zeus_remove': return `Zeus ${by} hat ${who} von ${l.label} entfernt.`
      case 'random': return `${who} wurde zufällig auf ${l.label} gesetzt.`
      case 'auto': return `${who} wurde automatisch auf ${l.label} gesetzt.`
      case 'slot_changed': return `Slot von ${who} wurde bei einer Änderung der Slotliste gelöscht.`
      case 'group_off': return `Zeus ${by} hat die Gruppe ausgeschaltet – ${who} wurde von ${l.label} ausgetragen.`
    }
  }
  const tone = (a: string) => a === 'no_unlock' ? 'danger' : a === 'zeus_remove' || a === 'displaced' || a === 'slot_changed' || a === 'group_off' ? 'gold' : 'soft'
  const lastDisplaced = slotLog.find(l => l.memberId === v.memberId && (l.action === 'displaced' || l.action === 'slot_changed'))
  const lastOwn = slotLog.find(l => l.memberId === v.memberId && l.action !== 'displaced' && l.action !== 'slot_changed')
  const displaced = !myKey && lastDisplaced && (!lastOwn || lastOwn.id < lastDisplaced.id)
    ? (slotLog.find(l => l.id > lastDisplaced.id - 3 && l.previousMemberId === v.memberId) ?? null)
    : null

  // Kopf, Briefing
  const [map] = st.m.mapId ? await db.select().from(s.catalogMap).where(eq(s.catalogMap.id, st.m.mapId)) : []
  const [loadout] = st.m.loadoutId ? await db.select().from(s.catalogLoadout).where(eq(s.catalogLoadout.id, st.m.loadoutId)) : []
  const [brief] = await db.select().from(s.briefing).where(eq(s.briefing.missionId, missionId))
  // WUN-71: abgeschlossene Missionen behalten die Katalog-Bewaffnung von damals
  if (brief && missionClosed(st.m, now)) brief.data = await freezeMissionArms(db, missionId, brief.data) as typeof brief.data
  const [training] = await db.select().from(s.missionTraining).where(eq(s.missionTraining.missionId, missionId))
  const trainingSkills = training ? await missionSkillsOf(db, missionId) : []
  const devices = await loadRadioDevices(db)
  const radio = defaultDevice(devices, 'kurz')
  // Sichtbarkeit je Baustein (WUN-62): verborgene Bausteine verlassen den Server nicht
  const viewer = blockViewerOf(st, v, now)
  const { briefing: b, withheld, hiddenRefs } = briefingForViewer(brief?.data ?? {}, viewer)
  const radioList = st.m.radio ? normalizeListRadio(st.m.radio) : null
  const plan = hasRadio(st.groups, radioList) ? radioPlan(st.groups, radioList ?? { nets: [] }, devices) : null
  const leadOf = (gk: string) => {
    const g = st.groups.find(x => x.key === gk)
    if (!g) return ''
    const i = g.slots.findIndex(x => master.roleMatch(x.roleId, /fhr|führ/i))
    return i >= 0 ? nameOf(st.assignment[slotKey(g.key, i)]) : ''
  }
  const fmtTime = (d: Date) => new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit' }).format(d)
  const fmtDate = (d: Date) => new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' }).format(d)
  const leads = Object.fromEntries(st.groups.map(g => [g.key, leadOf(g.key)]))
  const platoonLead = Object.values(leads).find((_, i) => st.groups[i]?.kind === 'fuehrung' && st.groups[i]?.key !== 'zeus') ?? ''
  const vars = briefingVars({
    title: st.m.title,
    typeLabel: eventTypeLabel(st.m.type),
    map: map?.name ?? st.m.mapName,
    date: fmtDate(st.m.startsAt),
    start: fmtTime(st.m.startsAt),
    end: fmtTime(st.m.endsAt),
    up1: st.ups[0] ? `${fmtDate(st.ups[0])} ${fmtTime(st.ups[0])}` : '',
    up2: st.ups[1] ? `${fmtDate(st.ups[1])} ${fmtTime(st.ups[1])}` : '',
    loadout: loadout?.name ?? '',
    dlcs: st.dlcIds.map(dlcName),
    zeus: st.zeusIds.map(nameOf),
    builder: nameOf(st.m.builderId),
    platoonLead,
    leads,
    ownForces: groups.filter(g => g.mode !== 'off').map(g => `${g.short} (${g.filled}/${g.total})`).join(', '),
    yesCount: participants.filter(p => p.status === 'yes').length,
    groups: st.groups,
    briefing: b,
    radio: plan,
  })
  const vm = varMap(vars)
  const rej = await lastRejection(db, missionId)
  const [opOfMission] = await db.select({ id: s.operation.id }).from(s.operation).where(eq(s.operation.missionId, missionId))
  const approverName = st.approval?.approvedById ? (await db.select({ c: s.member.callsign }).from(s.member).where(eq(s.member.id, st.approval.approvedById)))[0]?.c ?? '' : ''
  const [settings] = await db.select({ slotView: s.accountSetting.slotView }).from(s.accountSetting).where(eq(s.accountSetting.memberId, v.memberId))
  const bingo = await bingoTabVisible(db, missionId, v.memberId, now, !!v.isSuperuser || v.permissions.includes('bingo.manage'))

  return {
    id: st.m.id,
    /** Reiter „Bingo“ zeigen (Modul an, Bingo im Konto an, mit „Ja“ oder Slot dabei; Bingo-Verwaltung immer) */
    bingo,
    eventNo: st.m.eventNo,
    type: st.m.type,
    typeLabel: eventTypeLabel(st.m.type),
    typeColor: typeColor(st.m.type),
    status: st.m.status,
    title: st.m.title,
    startsAt: st.m.startsAt,
    endsAt: st.m.endsAt,
    /** Läuft (auch über das geplante Ende hinaus, bis die Mission beendet ist) */
    running: missionRunning(st.m, now),
    /** Beendet: AAR-Formular statt Slotting; nach dem AAR das vergangene Event */
    over: missionClosed(st.m, now),
    closedAt: st.m.closedAt,
    /** Schließt das Portal die Mission automatisch ab? Zeitpunkt (Einstellung Missionsende), sonst null = nur die Leitung */
    autoCloseAt: autoCloseAt(st.m, missionSettings),
    /** Vorzeitig beendet: geplantes Ende; abgebrochen: Zeitpunkt, Grund, Stundenregel */
    plannedEndsAt: st.m.plannedEndsAt,
    abort: st.m.abortedAt ? { at: st.m.abortedAt, reason: st.m.abortReason, hours: st.m.abortHours, hoursLabel: abortHoursLabel(st.m.abortHours) } : null,
    endOptions: abortHoursFor(st.m.type as EventType).map(x => ({ key: x.key, label: x.label, hint: x.hint })),
    operationId: opOfMission?.id ?? null,
    signupOpensAt: st.m.signupOpensAt,
    /** Eigener Ablauf des Abends; null = Standard aus der Landingpage */
    schedule: normalizeSchedule(st.m.schedule),
    map: { id: map?.id ?? null, name: map?.name ?? st.m.mapName, biome: map?.biome ?? '', image: missionImage(st.m.id, st.m.coverUploadId, map?.image) },
    /** Eigenes Missionsbild gesetzt (WUN-44); `map.image` zeigt es dann schon */
    hasCover: !!st.m.coverUploadId,
    loadout: loadout ? { id: loadout.id, name: loadout.name } : null,
    /** Fest eingetragene Modset-Version; leer = immer die aktuelle */
    modsetVersion: st.m.modsetVersion,
    /** Arma-3-Server: gewählter oder Standard; Zugangsdaten erst, wenn er offen ist (Leitung immer) */
    gameServer: await missionServerView(db, st.m, { manage }, now),
    gameServerId: st.m.gameServerId,
    /** Eigene Discord-Texte des Missionserstellers */
    announceNote: st.m.announceNote,
    reminderNote: st.m.reminderNote,
    reminder2Note: st.m.reminder2Note,
    dlcs: st.dlcIds.map(id => ({ id, name: dlcName(id) })),
    ups: st.ups,
    upsPassed: ups,
    upLabel: ups === 0 ? 'VOR 1st UP' : ups === 1 ? 'NACH 1st UP · +1' : 'NACH 2nd UP · +2',
    zeus: st.zeusIds.map(id => ({ id, callsign: nameOf(id) })),
    builder: st.m.builderId ? { id: st.m.builderId, callsign: nameOf(st.m.builderId) } : null,
    createdBy: nameOf(st.m.createdById),
    changedBy: nameOf(st.m.changedById),
    training: training ? { areaId: training.areaId, area: master.areas.find(a => a.id === training.areaId)?.name ?? '', trainer: nameOf(training.trainerId), trainerId: training.trainerId, contents: training.contents, skills: trainingSkills } : null,
    limitsOverridden: st.m.limitsOverridden,
    limitsFree: st.m.limitsFree,
    teamSetId: st.m.sourceTeamSetId,
    perms: {
      manage,
      /** „Server offen“ melden: Leitung der Mission und wer sie erstellt hat */
      serverOpen: manage || st.m.createdById === v.memberId,
      approve: approver,
      manageAll: v.permissions.includes('mission.manage'),
      reserve: v.permissions.includes('signup.reserve'),
      offConfirm: v.permissions.includes('signup.offConfirm'),
      /** Teilnahmen anderer ändern oder Anmeldungen entfernen (nur solange die Mission veröffentlicht ist) */
      participation: canEditParticipation(st, v) && st.m.status === 'published',
      editDetails: manage || (st.m.status === 'ended' && v.permissions.includes('event.edit')),
      end: manage && canEndEarly(st.m, now),
      ownTemplates: v.permissions.includes('slots.own'),
      resubmit: st.m.status === 'rejected' && (st.m.createdById === v.memberId || v.permissions.includes('mission.manage')),
      /** Mission als neuen Entwurf kopieren (wer Missionen erstellen darf) */
      copyDraft: v.permissions.includes('mission.create'),
      /** Mission samt Einsatz löschen (nur Superuser) */
      deleteEvent: !!v.isSuperuser,
    },
    gate: { ok: gate.ok && st.m.status === 'published', why: gate.why ?? null, until: gate.until ?? null, text: gateText(gate, gateDate) },
    approval: {
      pending,
      neverApproved: !st.approval,
      issues: ps.issues.map(i => ({ text: i.text, kind: i.kind, fresh: ps.fresh.includes(i) })),
      approvedAt: st.approval?.approvedAt ?? null,
      approvedBy: approverName,
      rejection: rej ? { reason: rej.reason, by: rej.by ?? '', at: rej.at } : null,
      /** Kommentar des Zeus zur Genehmigung (Ticket „Kommentar bei genehmigungspflichtigem Slot“) */
      note: st.m.approvalNote ? { text: st.m.approvalNote, by: nameOf(st.m.approvalNoteById) } : null,
    },
    me: {
      memberId: v.memberId,
      signup: mySignup,
      comment: st.signups.get(v.memberId)?.comment ?? '',
      slotKey: myKey,
      /** Slot-Rotation: was für dich in dieser Mission gilt */
      rotation: canSlot ? [...rotationNotes].slice(0, 6) : [],
      slotLabel: myKey ? slotLabelOf.get(v.memberId) ?? '' : '',
      slotHolder: myKey ? groups.flatMap(g => g.slots).find(x => x.key === myKey)?.holder ?? null : null,
      myUnlockText: myKey ? UNLOCK_LABELS[codeOf(v.memberId, groups.flatMap(g => g.slots).find(x => x.key === myKey)!.roleId)] : '',
      drillLiable: drillLiable(st.m.type, !!me?.exempt),
      absence: participants.find(p => p.id === v.memberId)?.absence ?? null,
      missingDlcs: missionDlcMissing.map(id => ({ id, name: dlcName(id) })),
      displaced: displaced ? { by: nameOf(displaced.actorId), slot: displaced.label, zeus: displaced.action === 'zeus_assign' } : null,
      slotView: settings?.slotView ?? 'tiles',
      hours: noHours && st.m.type === 'training' && training
        ? `${hours.toString().replace('.', ',')} h Ausbildungszeit · ${master.areas.find(a => a.id === training.areaId)?.name ?? ''}`
        : myKey && !noHours ? groups.flatMap(g => g.slots).find(x => x.key === myKey)!.hours : '',
    },
    stats: { filled: sl.ev.filled, fest, free: sl.ev.free, locked: sl.ev.locked, pct: sl.ev.filled + sl.ev.free ? Math.round(sl.ev.filled / (sl.ev.filled + sl.ev.free) * 100) : 0 },
    yesWithoutSlot: participants.filter(p => p.status === 'yes' && !p.slot).length,
    condLost,
    groups,
    participants,
    ...await (async () => {
      // Aktive Mitglieder ohne Rückmeldung (Filter „Alle Mitglieder“ der Teilnahmeübersicht, MI-13)
      const all = await db.select({ id: s.member.id, callsign: s.member.callsign }).from(s.member)
        .where(and(eq(s.member.kind, 'person'), isNull(s.member.dischargedOn))).orderBy(asc(s.member.callsign))
      const seen = new Set(participants.map(p => p.id))
      const open = all.filter(x => !seen.has(x.id))
      return { noResponse: open.length, noResponseList: open }
    })(),
    slotLog: slotLog.map(l => ({ id: l.id, at: l.at, text: logText(l), tone: tone(l.action) })),
    missionLog: mlog.map(l => ({ id: l.id, at: l.at, kind: l.kind, text: l.text, items: l.items ?? [], by: nameOf(l.actorId) })),
    briefing: {
      data: { ...b, map: mapForViewer(b.map, manage || (st.m.status === 'ended' && v.permissions.includes('event.edit'))) },
      resolved: Object.fromEntries(Object.entries(b).filter(([k]) => k !== 'map').map(([k, val]) => [k, typeof val === 'string' ? resolvePlaceholders(val, vm.values) : val])),
      vars,
      open: openPlaceholders(b, vm),
      nets: plan ? [] : radioNets(st.groups, b, radio?.name ?? '', { zeus: nameOf(st.zeusIds[0]), platoon: platoonLead, groups: leads }),
      /** Funkplan aus der Slotliste (neue Missionen); null = alte Mission, Funk steht in `nets` */
      radio: plan ? await radioView(db, st, plan, radioList ?? { nets: [] }, devices, { manage, memberId: v.memberId, myKey, nameOf }) : null,
      updatedAt: brief?.updatedAt ?? null,
      /** Letzte Briefing-Änderung mit Grund und Änderungen (FED-15), nur für die Leitung */
      lastChange: manage ? (l => (l ? { at: l.at, text: l.text, items: l.items ?? [] } : null))(mlog.find(l => l.kind === 'briefing')) : null,
      /** Lagekarte / Operationsskizze (ME-33) */
      attachments: (await listAttachments(db, missionId)).filter(a => !hiddenRefs.has(a.ref)),
      /** Baustein-Arten, die der Betrachter nicht sieht (Seitenspalte zeigt Kette/Karte dann auch nicht) */
      withheld,
      /** Leitung: sieht alle Bausteine, verborgene mit Markierung */
      seesAll: viewer.all,
      /** Baustein „Zeitplan des Abends“ (WUN-62): Ablauf der Mission mit Uhrzeit, nur wenn der Baustein vorkommt */
      schedule: b.blocks?.some(x => x.t === 'ablauf')
        ? scheduleTimes(normalizeSchedule(st.m.schedule) ?? guestSettings((await loadPublishedLanding(db)).page).steps, st.m.startsAt, st.m.endsAt)
            .map(x => ({ time: fmtTime(x.at), title: x.title, text: x.text }))
        : [],
      /** Baustein „Fahrzeuge & Fuhrpark“ (WUN-59): genutzte Katalog-Fahrzeuge */
      vehicles: await (async () => {
        const ids = (b.blocks ?? []).flatMap(x => (x.t === 'fahrzeuge' ? x.d.vehicles ?? [] : [])).flatMap(x => (x.vid ? [x.vid] : []))
        return ids.length ? listVehicles(db, ids) : []
      })(),
    },
    unlockShort: UNLOCK_SHORT,
  }
}

/** Funkplan für die Einsatzseite: Netze mit Führer, Hinweise, Funkzettel, was der Betrachter ändern darf, Werte der Vorlage */
async function radioView(db: Db, st: MissionState, plan: RadioPlanNet[], list: ListRadio, devices: RadioDevice[], o: { manage: boolean, memberId: number, myKey: string | null, nameOf: (id: number | null | undefined) => string }) {
  const holder = (g: GroupDef, role: 'lead' | 'squadLead', squad?: string) => {
    const i = g.slots.findIndex((x, idx) => slotRadioRole(g, idx) === role && (squad === undefined || x.squadKey === squad))
    return i >= 0 ? o.nameOf(st.assignment[slotKey(g.key, i)]) : ''
  }
  const lead = (n: RadioPlanNet) => {
    if (n.kind === 'lr') return o.nameOf(st.zeusIds[0])
    const g = st.groups.find(x => x.key === n.groupKey)
    if (!g) return ''
    return n.kind === 'team' ? holder(g, 'lead') : holder(g, 'squadLead', n.key.split(':')[2])
  }
  // Werte der Vorlage für „↺ Vorlage“ (Vorlage kann sich seit dem Erstellen geändert haben)
  const template: Record<string, { radioId: number | null, value: string }> = {}
  if (st.m.sourceTeamSetId) {
    const [t] = await db.select({ radio: s.teamSet.radio }).from(s.teamSet).where(eq(s.teamSet.id, st.m.sourceTeamSetId))
    const tg = await loadSlotList(db, { teamSetId: st.m.sourceTeamSetId })
    for (const n of radioPlan(tg, normalizeListRadio(t?.radio ?? null), devices)) template[n.key] = { radioId: n.radioId, value: n.value }
  }
  const active = st.groups.filter(g => g.mode !== 'off')
  const my = o.myKey ? parseSlotKey(o.myKey) : null
  return {
    nets: plan.map(n => ({ ...n, lead: lead(n) })),
    conflicts: radioConflicts(plan),
    devices,
    list,
    teams: active.map(g => ({
      key: g.key,
      name: groupShortName(g.name),
      zeus: isZeusGroup(g),
      lr: g.radio?.lr ?? null,
      reportsTo: g.radio?.reportsTo ?? '',
      reportsToLabel: reportsToOf(st.groups, g)?.label ?? null,
    })),
    canEditAll: o.manage,
    editGroups: o.manage ? active.map(g => g.key) : leadGroupsOf(st.groups, st.assignment, o.memberId),
    card: my ? slotRadioCard(st.groups, plan, my.group, my.index) : null,
    template,
  }
}

export type MissionPage = NonNullable<Awaited<ReturnType<typeof missionPage>>>

/** Nächste anstehende Missionen ohne Schranke (für die Weiterleitung nach dem Erstellen u. a.) */
export async function missionExists(db: Db, id: number) {
  const [r] = await db.select({ id: s.mission.id }).from(s.mission).where(eq(s.mission.id, id))
  return !!r
}
