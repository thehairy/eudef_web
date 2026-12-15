/**
 * Mission erstellen (ME-01 bis ME-12) und Event-Details bearbeiten: Eckdaten, Zeus, Uptiering, DLCs, Slotliste
 * aus Team-Vorlage und Presets, Genehmigung bei Abweichungen. Ohne Nitro-Abhängigkeiten.
 */
import { and, asc, eq, inArray, isNull, loadPresets, loadSlotList, max, or, saveSlotList, schema as s, type Database, type StoredGroup } from '@eudef/db'
import {
  approvalIssues, briefingReadingErrors, detailsChangeItems, type DetailsSnapshot, type EventType, eventTypeLabel, LIMITS_FREE_KEY, limitsAdvisory, missionDates, missionRequiredErrors, nextEventNo, normalizeBriefing, normalizeSchedule, pendingState,
  type ScheduleStep, scheduleErrors,
  defaultListRadio, hasRadio, type ListRadio, mayUseMissionType, normalizeListRadio, withoutOffGroups,
} from '@eudef/domain'
import { type Viewer, sanitizeGroups } from './mission-actions.ts'
import { approvalContext, loadMaster } from './mission-data.ts'
import { aarBlock } from './aar.ts'
import { ServiceError } from './member-admin.ts'
import { sortByName } from './mission-admin.ts'
import { listGameservers } from './gameservers.ts'
import { modsetVersions } from './modset.ts'
import { writeMissionSkills } from './skilltree-missions.ts'
import { loadPublishedLanding } from './landing.ts'
import { guestSettings } from './public-mission.ts'
import type { Db } from './people.ts'
import { loadRadioDevices } from './radio.ts'
import { loadMissionSettings } from './mission-settings.ts'
import { deleteUploads, missionUploadIds } from './uploads.ts'

type Tx = Parameters<Parameters<Database['transaction']>[0]>[0]

export interface MissionDetailsInput {
  type: EventType
  title: string
  /** YYYY-MM-DD, Europe/Berlin */
  date: string
  start: string
  end: string
  /** ISO-Zeitpunkte; leer = Standard (3 bzw. 1 Tag vorher 19:00) */
  up1?: string | null
  up2?: string | null
  /** Anmeldung (Slots) öffnet, ISO; leer = sofort */
  signupOpensAt?: string | null
  mapId: number | null
  mapName: string
  loadoutId: number | null
  /** Modset-Version für die Mission; leer/fehlend = immer die aktuelle */
  modsetVersion?: string
  /** Arma-3-Server (Verbindungen › Gameserver); null = Standard-Server, fehlend = unverändert (nur beim Bearbeiten) */
  gameServerId?: number | null
  /** Eigene Discord-Texte: Ankündigung ({hinweis}) und Erinnerung zu den UPs ({erinnerung}); fehlend = unverändert */
  announceNote?: string
  reminderNote?: string
  /** Erinnerung zum 2nd UP ({erinnerung} im Post zum 2nd UP); fehlend = unverändert */
  reminder2Note?: string
  dlcIds: number[]
  /** Reihenfolge: erster = Hauptzeus */
  zeusIds: number[]
  builderId: number | null
  training?: { areaId: number, trainerId: number | null, contents: string[], skills?: { projectId: string, skillId: string, name: string }[] } | null
  /** Eigener Ablauf des Abends; null = Standard aus der Landingpage, fehlend = unverändert (nur beim Bearbeiten) */
  schedule?: ScheduleStep[] | null
}

export interface MissionCreateInput extends MissionDetailsInput {
  /** Abgelehnte Mission erneut einreichen */
  missionId?: number | null
  teamSetId: number | null
  groups: StoredGroup[]
  /** Longrange-Netze; fehlt es, kommen sie aus der Team-Vorlage */
  radio?: ListRadio | null
  limitsOverridden: boolean
  /** „Ohne Genehmigung“ (Spezialevent): schließt „Slotlimits überschreiben“ ein, braucht selbst einmal eine Genehmigung */
  limitsFree?: boolean
  /** Feste Inhaber aus der Slotliste übernehmen (Standard); mit false startet die Mission ohne feste Besetzung */
  useFixedHolders?: boolean
  /** Kommentar für die Genehmigung, wenn die Slotliste eine braucht (z. B. Begrenzung bewusst missachtet) */
  approvalNote?: string
  briefing?: unknown
}

/** Auswahllisten für den Assistenten (02 › Neue Mission) und die Event-Details */
export async function wizardData(db: Db, v: Viewer) {
  const master = await loadMaster(db)
  const ownSlots = v.permissions.includes('slots.own')
  const [maps, loadouts, radios, sets, members] = await Promise.all([
    db.select().from(s.catalogMap).orderBy(asc(s.catalogMap.sort)),
    db.select().from(s.catalogLoadout).orderBy(asc(s.catalogLoadout.sort)),
    loadRadioDevices(db),
    db.select().from(s.teamSet).where(ownSlots ? or(eq(s.teamSet.ownerMemberId, v.id), isNull(s.teamSet.ownerMemberId)) : isNull(s.teamSet.ownerMemberId)).orderBy(asc(s.teamSet.sort)),
    db.select({ id: s.member.id, callsign: s.member.callsign }).from(s.member)
      .where(and(eq(s.member.kind, 'person'), isNull(s.member.dischargedOn))).orderBy(asc(s.member.callsign)),
  ])
  const teamSets = await Promise.all(sets.map(async t => ({ id: t.id, name: t.name, isStandard: t.isStandard, own: t.ownerMemberId !== null, disabled: t.disabled, radio: t.radio ?? null, groups: await loadSlotList(db, { teamSetId: t.id }) })))
  const presets = await loadPresets(db, null)
  const versions = await modsetVersions(db)
  const ownPresets = ownSlots ? await loadPresets(db, v.id) : []
  return {
    maps: sortByName(maps).map(m => ({ id: m.id, name: m.name, biome: m.biome, image: m.image })),
    loadouts: loadouts.map(l => ({ id: l.id, name: l.name })),
    /** Modset-Versionen zur Auswahl, aktuelle zuerst */
    modsetVersions: versions.map(x => ({ version: x.version, current: x.current, savedOn: x.savedOn })),
    /** Arma-3-Server zur Auswahl (ausgeblendete kommen mit, damit eine bestehende Wahl lesbar bleibt) */
    gameservers: (await listGameservers(db)).map(x => ({ id: x.id, name: x.name, note: x.note, isDefault: x.isDefault, disabled: x.disabled })),
    dlcs: [...master.dlcs].map(([id, name]) => ({ id, name })),
    radios,
    roles: master.roleList,
    areas: master.areas.map(a => ({ id: a.id, code: a.code, name: a.name, color: a.color })),
    limits: master.limits,
    /** Deaktivierte Team-Vorlagen kommen mit (`disabled`), weil Entwürfe und Überarbeitungen sie als Bezug für „Bereich geändert“ brauchen; angeboten werden sie nicht */
    teamSets,
    /** Deaktivierte Presets werden nirgends mehr angeboten */
    presets: presets.filter(p => !p.disabled).map(p => ({ ...p, own: false })).concat(ownPresets.filter(p => !p.disabled).map(p => ({ ...p, own: true }))),
    members,
    /** „Eigene Team-Vorlagen“: Gruppe/Trupp als eigene Vorlage speichern */
    canOwn: ownSlots,
    /** Überfälliger eigener AAR sperrt das Erstellen (AA-03, MI-06) */
    aarBlock: await aarBlock(db, v.id),
    /** Standard-Ablauf des Abends (Baustein „Nächste Einsätze“ der Landingpage), Vorlage für einen eigenen */
    scheduleDefault: guestSettings((await loadPublishedLanding(db)).page).steps,
    /** Standard-Vorlauf der UPs in Minuten vor Beginn (Adminpanel › Missionen › Einstellungen) */
    upDefaults: await loadMissionSettings(db).then(x => ({ up1Before: x.up1Before, up2Before: x.up2Before })),
  }
}

function dates(i: MissionDetailsInput, ups: { up1Before: number, up2Before: number }) {
  const errors = missionRequiredErrors({ title: i.title, map: i.mapId ? 'x' : i.mapName, date: i.date, end: i.end })
  if (!/^\d{1,2}:\d{2}$/.test(i.start)) errors.push('Beginn fehlt.')
  if (errors.length) throw new ServiceError(errors.join(' '), 400)
  const d = missionDates({ date: i.date, start: i.start, end: i.end, up1: i.up1 || null, up2: i.up2 || null }, ups)
  if (!d) throw new ServiceError('Datum oder Uhrzeit ungültig.', 400)
  if (d.up2 < d.up1) throw new ServiceError('Der 2nd UP muss nach dem 1st UP liegen.', 400)
  const opens = i.signupOpensAt ? new Date(i.signupOpensAt) : null
  if (opens && Number.isNaN(opens.getTime())) throw new ServiceError('„Anmeldung öffnet“ ist ungültig.', 400)
  if (Array.isArray(i.schedule)) {
    const bad = scheduleErrors(i.schedule.map(x => ({ at: String(x?.at ?? ''), title: String(x?.title ?? ''), text: String(x?.text ?? '') })))
    if (bad.length) throw new ServiceError(bad.join(' '), 400)
  }
  return { ...d, opens, schedule: normalizeSchedule(i.schedule) }
}

async function validRefs(tx: Tx, i: MissionDetailsInput, keepServerId: number | null = null) {
  const mv = i.modsetVersion?.trim() ?? ''
  if (mv && !(await modsetVersions(tx)).some(x => x.version === mv)) throw new ServiceError(`Modset-Version ${mv} gibt es nicht (mehr).`, 400)
  if (i.gameServerId !== undefined && i.gameServerId !== null) {
    if (!Number.isInteger(i.gameServerId)) throw new ServiceError('Unbekannter Gameserver.', 400)
    const [srv] = await tx.select({ id: s.gameServer.id, disabled: s.gameServer.disabled }).from(s.gameServer).where(eq(s.gameServer.id, i.gameServerId))
    if (!srv) throw new ServiceError('Diesen Gameserver gibt es nicht (mehr).', 400)
    if (srv.disabled && i.gameServerId !== keepServerId) throw new ServiceError('Dieser Gameserver ist ausgeblendet.', 400)
  }
  if (!i.zeusIds.length) throw new ServiceError('Bitte einen Hauptzeus wählen.', 400)
  const ids = [...new Set([...i.zeusIds, ...(i.builderId ? [i.builderId] : []), ...(i.training?.trainerId ? [i.training.trainerId] : [])])]
  const found = await tx.select({ id: s.member.id }).from(s.member).where(inArray(s.member.id, ids))
  if (found.length !== ids.length) throw new ServiceError('Unbekanntes Mitglied bei Zeus oder Missionsbauer.', 400)
  if (i.type === 'training' && !i.training?.areaId) throw new ServiceError('Ausbildung: Bitte einen Bereich wählen.', 400)
}

async function writeDetails(tx: Tx, missionId: number, i: MissionDetailsInput) {
  await tx.delete(s.missionZeus).where(eq(s.missionZeus.missionId, missionId))
  const zeus = [...new Set(i.zeusIds)]
  await tx.insert(s.missionZeus).values(zeus.map((memberId, n) => ({ missionId, memberId, position: n + 1 })))
  await tx.delete(s.missionDlc).where(eq(s.missionDlc.missionId, missionId))
  const dlcs = [...new Set(i.dlcIds)]
  if (dlcs.length) {
    const known = await tx.select({ id: s.catalogDlc.id }).from(s.catalogDlc).where(inArray(s.catalogDlc.id, dlcs))
    if (known.length) await tx.insert(s.missionDlc).values(known.map(d => ({ missionId, dlcId: d.id })))
  }
  await tx.delete(s.missionTraining).where(eq(s.missionTraining.missionId, missionId))
  if (i.type === 'training' && i.training) {
    await tx.insert(s.missionTraining).values({ missionId, areaId: i.training.areaId, trainerId: i.training.trainerId, contents: i.training.contents.map(x => x.trim()).filter(Boolean).slice(0, 50) })
  }
  await writeMissionSkills(tx, missionId, i.type === 'training' ? (i.training?.skills ?? []) : [])
}

async function writeUps(tx: Tx, missionId: number, up1: Date, up2: Date) {
  await tx.delete(s.missionUptier).where(eq(s.missionUptier.missionId, missionId))
  await tx.insert(s.missionUptier).values([{ missionId, stage: 1, at: up1 }, { missionId, stage: 2, at: up2 }])
}

/**
 * Mission anlegen bzw. abgelehnte Mission erneut einreichen. Ohne genehmigungspflichtige Punkte wird sie sofort
 * veröffentlicht, sonst wartet sie auf Genehmigung (Anmeldung gesperrt). Hauptzeus und – außer mit
 * `useFixedHolders: false` – die festen Inhaber aus der Vorlage werden gleich eingetragen.
 */
export async function createMission(db: Database, v: Viewer, input: MissionCreateInput, now = new Date()): Promise<{ id: number, pending: boolean }> {
  if (!v.permissions.includes('mission.create')) throw new ServiceError('Keine Berechtigung, Missionen zu erstellen.', 403)
  assertMissionType(v, input.type)
  // Überschreiten und „Spezialevent ohne Slotlimits“ darf jeder Ersteller setzen; echte Verstöße bzw. das Spezialevent
  // werden genehmigt (approvalIssues). „Spezialevent“ schließt das Überschreiten ein
  // Offduty (WUN-41): Begrenzungen nur als Hinweis, beide Schalter entfallen
  const advisory = limitsAdvisory(input.type)
  const limitsFree = !advisory && input.limitsFree === true
  const limitsOverridden = !advisory && (input.limitsOverridden || limitsFree)
  const block = await aarBlock(db, v.id, now)
  if (block) throw new ServiceError(`Dein AAR zu „${block.title}“ ist überfällig. Erst den AAR veröffentlichen, dann eine neue Mission anlegen.`, 409)
  const d = dates(input, await loadMissionSettings(db))
  // Zwei gleichzeitige Neuanlagen können dieselbe Event-Nummer ziehen → eindeutiger Index schlägt an, dann neu versuchen
  for (let attempt = 1; ; attempt++) {
    try {
      return await createOnce()
    }
    catch (e) {
      if (attempt >= 3 || !isEventNoClash(e)) throw e
    }
  }
  function createOnce() {
    return db.transaction(async (tx: Tx) => {
      await validRefs(tx, input)
      const master = await loadMaster(tx)
      // Ausgeschaltete Teams werden nicht mit angelegt (BUG-23), sonst tauchen sie im Zeus-Modus wieder auf
      const used = withoutOffGroups(input.groups)
      const groups = sanitizeGroups(input.useFixedHolders !== false ? used : withoutFixedHolders(used), master)
      if (!groups.some(g => g.slots.length)) throw new ServiceError('Die Slotliste ist leer.', 400)
      const ref = input.teamSetId ? await loadSlotList(tx, { teamSetId: input.teamSetId }) : null
      // Wer selbst genehmigen darf, braucht für „Ohne Genehmigung“ keinen Genehmigungsschritt
      const preApproved = limitsFree && v.permissions.includes('mission.approve') ? [LIMITS_FREE_KEY] : []
      const ps = pendingState(approvalIssues(groups, limitsOverridden, ref, approvalContext(master), limitsFree, advisory), preApproved)
      // Ohne Abweichung gilt die Liste als genehmigt (leere Schlüssel), sonst wartet sie
      const status = ps.pending ? 'pending_approval' : 'published'
      const values = {
        type: input.type,
        status,
        title: input.title.trim().slice(0, 255),
        startsAt: d.startsAt,
        endsAt: d.endsAt,
        mapId: input.mapId,
        mapName: input.mapId ? '' : input.mapName.trim().slice(0, 128),
        loadoutId: input.loadoutId,
        modsetVersion: input.modsetVersion?.trim() ?? '',
        gameServerId: input.gameServerId ?? null,
        announceNote: input.announceNote?.trim().slice(0, 1000) ?? '',
        reminderNote: input.reminderNote?.trim().slice(0, 1000) ?? '',
        reminder2Note: input.reminder2Note?.trim().slice(0, 1000) ?? '',
        builderId: input.builderId,
        signupOpensAt: d.opens,
        schedule: d.schedule,
        publishedAt: status === 'published' ? now : null,
        limitsOverridden,
        limitsFree,
        approvalNote: status === 'pending_approval' ? (input.approvalNote ?? '').trim().slice(0, 1000) : '',
        approvalNoteById: status === 'pending_approval' && input.approvalNote?.trim() ? v.id : null,
        sourceTeamSetId: input.teamSetId,
        radio: await missionRadio(tx, input, groups),
        changedById: v.id,
      } as const

      let id: number
      if (input.missionId) {
        const [m] = await tx.select().from(s.mission).where(eq(s.mission.id, input.missionId)).for('update')
        if (!m) throw new ServiceError('Mission nicht gefunden.', 404)
        if (m.status !== 'rejected' && m.status !== 'draft') throw new ServiceError('Nur abgelehnte Missionen lassen sich erneut einreichen.', 409)
        if (m.createdById !== v.id && !v.permissions.includes('mission.manage')) throw new ServiceError('Nur der Ersteller kann die Mission erneut einreichen.', 403)
        id = m.id
        await tx.update(s.mission).set(values).where(eq(s.mission.id, id))
        await tx.delete(s.slotAssignment).where(eq(s.slotAssignment.missionId, id))
        await tx.delete(s.slotGuest).where(eq(s.slotGuest.missionId, id))
        await tx.update(s.missionRejection).set({ seenAt: now }).where(eq(s.missionRejection.missionId, id))
      }
      else {
        const [a] = await tx.select({ n: max(s.mission.eventNo) }).from(s.mission)
        const [b] = await tx.select({ n: max(s.operation.eventNo) }).from(s.operation)
        const eventNo = nextEventNo([a?.n ?? null, b?.n ?? null])
        id = (await tx.insert(s.mission).values({ ...values, eventNo, createdById: v.id }))[0].insertId
      }
      await writeDetails(tx, id, input)
      await writeUps(tx, id, d.up1, d.up2)
      await saveSlotList(tx, { missionId: id }, groups)
      if (!ps.pending) {
        const self = preApproved.length ? { approvedById: v.id, approvedAt: now } : { approvedById: null, approvedAt: null }
        await tx.insert(s.missionApproval).values({ missionId: id, snapshot: groups, approvedKeys: preApproved, ...self })
          .onDuplicateKeyUpdate({ set: { snapshot: groups, approvedKeys: preApproved, ...self } })
      }
      else {
        await tx.delete(s.missionApproval).where(eq(s.missionApproval.missionId, id))
      }
      if (input.briefing !== undefined) {
        const readingErrors = briefingReadingErrors((input.briefing as { reading?: unknown } | null)?.reading)
        if (readingErrors.length) throw new ServiceError(readingErrors.join(' '), 400)
        const b = normalizeBriefing(input.briefing)
        await tx.insert(s.briefing).values({ missionId: id, data: b as unknown as Record<string, unknown>, updatedById: v.id })
          .onDuplicateKeyUpdate({ set: { data: b as unknown as Record<string, unknown>, updatedById: v.id } })
      }

      // Hauptzeus auf den Hauptzeus-Slot, feste Inhaber auf ihre Slots (fest, wie vom Zeus eingeteilt)
      const taken = new Set<number>()
      const place = async (slotId: number, memberId: number) => {
        if (taken.has(memberId)) return
        taken.add(memberId)
        await tx.insert(s.slotAssignment).values({ missionId: id, slotId, memberId, assignedAt: now, assignedById: v.id, zeusConfirmedAt: now, zeusConfirmedById: v.id })
        await tx.insert(s.signup).values({ missionId: id, memberId, status: 'yes', comment: '' }).onDuplicateKeyUpdate({ set: { status: 'yes' } })
      }
      const saved = await loadSlotList(tx, { missionId: id })
      const hz = saved.flatMap(g => g.slots).find(x => master.roleMatch(x.roleId, /hauptzeus/i) && !x.fixedMemberId)
      if (hz?.id) await place(hz.id, input.zeusIds[0]!)
      for (const g of saved) for (const x of g.slots) if (x.fixedMemberId && x.id) await place(x.id, x.fixedMemberId)

      await tx.insert(s.missionLog).values({
        missionId: id,
        kind: ps.pending ? 'details' : 'published',
        text: ps.pending ? `${v.callsign} hat die Mission eingereicht – wartet auf Genehmigung.` : `${v.callsign} hat die Mission veröffentlicht.`,
        items: ps.pending ? ps.fresh.map(x => x.text) : null,
        actorId: v.id,
        at: now,
      })
      return { id, pending: ps.pending }
    })
  }
}

/** Slotliste ohne feste Inhaber (Assistent ohne „Feste Slots verwenden“) */
/** Longrange-Netze der neuen Mission: mitgeschickt, sonst aus der Team-Vorlage, sonst Standard, wenn Teams Funk haben */
async function missionRadio(db: Db, input: MissionCreateInput, groups: StoredGroup[]): Promise<ListRadio | null> {
  if (input.radio !== undefined) return input.radio ? normalizeListRadio(input.radio) : null
  if (input.teamSetId) {
    const [t] = await db.select({ radio: s.teamSet.radio }).from(s.teamSet).where(eq(s.teamSet.id, input.teamSetId))
    if (t?.radio) return normalizeListRadio(t.radio)
  }
  return hasRadio(groups, null) ? defaultListRadio(await loadRadioDevices(db)) : null
}

/** Ausbildung und Manöver brauchen neben „Missionen erstellen“ eine eigene Funktion (FED-8) */
function assertMissionType(v: Viewer, type: EventType) {
  if (mayUseMissionType(v.permissions, type)) return
  throw new ServiceError(`Für ${type === 'training' ? 'Ausbildungen' : 'Manöver'} fehlt dir die Funktion „${type === 'training' ? 'Ausbildungen erstellen' : 'Manöver erstellen'}“.`, 403)
}

export function withoutFixedHolders(groups: StoredGroup[]): StoredGroup[] {
  return groups.map(g => ({ ...g, slots: g.slots.map(x => ({ ...x, fixedMemberId: null })) }))
}

/** ER_DUP_ENTRY auf mission.eventNo (auch verpackt als DrizzleQueryError.cause) */
function isEventNoClash(e: unknown): boolean {
  for (let c: unknown = e; c; c = (c as { cause?: unknown }).cause) {
    const err = c as { code?: string, message?: string }
    if (err.code === 'ER_DUP_ENTRY' && /eventNo/i.test(err.message ?? '')) return true
  }
  return false
}

const WHEN = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
const when = (d: Date | null | undefined) => d ? `${WHEN.format(d).replace(',', '')} Uhr` : ''

/** Anzeigestand der Event-Details für das Protokoll (WUN-63), Felder in Formular-Reihenfolge */
async function detailsSnapshot(tx: Tx, missionId: number): Promise<DetailsSnapshot> {
  const [m] = await tx.select().from(s.mission).where(eq(s.mission.id, missionId))
  if (!m) return []
  const [map] = m.mapId ? await tx.select({ name: s.catalogMap.name }).from(s.catalogMap).where(eq(s.catalogMap.id, m.mapId)) : []
  const [loadout] = m.loadoutId ? await tx.select({ name: s.catalogLoadout.name }).from(s.catalogLoadout).where(eq(s.catalogLoadout.id, m.loadoutId)) : []
  const [server] = m.gameServerId ? await tx.select({ name: s.gameServer.name }).from(s.gameServer).where(eq(s.gameServer.id, m.gameServerId)) : []
  const ups = await tx.select().from(s.missionUptier).where(eq(s.missionUptier.missionId, missionId))
  const dlcs = await tx.select({ name: s.catalogDlc.name }).from(s.missionDlc).innerJoin(s.catalogDlc, eq(s.catalogDlc.id, s.missionDlc.dlcId))
    .where(eq(s.missionDlc.missionId, missionId))
  const [tr] = await tx.select({ area: s.area.name, trainer: s.member.callsign, contents: s.missionTraining.contents }).from(s.missionTraining)
    .innerJoin(s.area, eq(s.area.id, s.missionTraining.areaId)).leftJoin(s.member, eq(s.member.id, s.missionTraining.trainerId))
    .where(eq(s.missionTraining.missionId, missionId))
  const skills = await tx.select({ name: s.missionSkill.lmsName }).from(s.missionSkill).where(eq(s.missionSkill.missionId, missionId)).orderBy(asc(s.missionSkill.sort))
  const up = (n: number) => when(ups.find(u => u.stage === n)?.at)
  const sched = m.schedule ? m.schedule.map(x => `${x.at} ${x.title}`.trim()).join(' · ') || 'leer' : 'Standard'
  return [
    ['Art', eventTypeLabel(m.type)],
    ['Titel', m.title],
    ['Beginn', when(m.startsAt)],
    ['Ende', when(m.endsAt)],
    ['1st UP', up(1)],
    ['2nd UP', up(2)],
    ['Anmeldung öffnet', m.signupOpensAt ? when(m.signupOpensAt) : 'sofort'],
    ['Karte', map?.name ?? m.mapName],
    ['Loadout', loadout?.name ?? ''],
    ['DLCs', dlcs.map(d => d.name).sort((a, b) => a.localeCompare(b, 'de')).join(', ')],
    ['Modset', m.modsetVersion || 'immer aktuell'],
    ['Gameserver', server?.name ?? 'Standard'],
    ['Ausbildungsbereich', tr?.area ?? ''],
    ['Ausbilder', tr?.trainer ?? ''],
    ['Ausbildungsinhalte', (tr?.contents ?? []).join(', ')],
    ['Skilltree-Skills', skills.map(x => x.name).join(', ')],
    ['Ablauf', sched],
    ['Hinweis Ankündigung', m.announceNote],
    ['Erinnerung 1st UP', m.reminderNote],
    ['Erinnerung 2nd UP', m.reminder2Note],
  ]
}

/** Event-Details bearbeiten (ME-22): Zeus, Missionsbauer, „Alle Missionen verwalten“; nach dem AAR „Events nachbearbeiten“ */
export async function updateDetails(db: Database, v: Viewer, missionId: number, input: MissionDetailsInput, now = new Date()) {
  const d = dates(input, await loadMissionSettings(db))
  return db.transaction(async (tx: Tx) => {
    const [m] = await tx.select().from(s.mission).where(eq(s.mission.id, missionId)).for('update')
    if (!m) throw new ServiceError('Mission nicht gefunden.', 404)
    const zeus = (await tx.select().from(s.missionZeus).where(eq(s.missionZeus.missionId, missionId))).map(z => z.memberId)
    const may = v.permissions.includes('mission.manage') || zeus.includes(v.id) || m.builderId === v.id || (m.status === 'ended' && v.permissions.includes('event.edit'))
    if (!may) throw new ServiceError('Event-Details bearbeiten dürfen Zeus, Missionsbauer und „Alle Missionen verwalten“.', 403)
    /* Wie in der Demo ändert „Event-Details bearbeiten“ weder Hauptzeus noch Missionsbauer */
    const stored = (await tx.select().from(s.missionZeus).where(eq(s.missionZeus.missionId, missionId)).orderBy(asc(s.missionZeus.position))).map(z => z.memberId)
    input = { ...input, zeusIds: stored.length ? stored : input.zeusIds, builderId: m.builderId }
    // Typ unverändert lassen geht immer; wechseln nur auf einen Typ, den man auch anlegen darf
    if (input.type !== m.type) assertMissionType(v, input.type)
    await validRefs(tx, input, m.gameServerId)
    const before = await detailsSnapshot(tx, missionId)
    await tx.update(s.mission).set({
      type: input.type,
      title: input.title.trim().slice(0, 255),
      startsAt: d.startsAt,
      endsAt: d.endsAt,
      // Ende in die Zukunft verschoben: die abgeschlossene (noch nicht ausgewertete) Mission läuft wieder
      ...(m.status === 'published' && m.closedAt && d.endsAt > now ? { closedAt: null } : {}),
      mapId: input.mapId,
      mapName: input.mapId ? '' : input.mapName.trim().slice(0, 128),
      loadoutId: input.loadoutId,
      ...(input.modsetVersion !== undefined ? { modsetVersion: input.modsetVersion.trim() } : {}),
      ...(input.gameServerId !== undefined ? { gameServerId: input.gameServerId } : {}),
      ...(input.announceNote !== undefined ? { announceNote: input.announceNote.trim().slice(0, 1000) } : {}),
      ...(input.reminderNote !== undefined ? { reminderNote: input.reminderNote.trim().slice(0, 1000) } : {}),
      ...(input.reminder2Note !== undefined ? { reminder2Note: input.reminder2Note.trim().slice(0, 1000) } : {}),
      builderId: input.builderId,
      signupOpensAt: d.opens,
      ...(input.schedule !== undefined ? { schedule: d.schedule } : {}),
    }).where(eq(s.mission.id, missionId))
    await writeDetails(tx, missionId, input)
    await writeUps(tx, missionId, d.up1, d.up2)
    // WUN-63: das Protokoll nennt, was sich geändert hat (alt → neu); ohne Änderung kein Eintrag
    const items = detailsChangeItems(before, await detailsSnapshot(tx, missionId))
    if (items.length) await tx.insert(s.missionLog).values({ missionId, kind: 'details', text: `${v.callsign} hat die Event-Details geändert:`, items, actorId: v.id, at: now })
  })
}

/** Abgelehnte Mission verwerfen (Ersteller) */
export async function discardMission(db: Database, v: Viewer, missionId: number) {
  const [m] = await db.select().from(s.mission).where(eq(s.mission.id, missionId))
  if (!m) throw new ServiceError('Mission nicht gefunden.', 404)
  if (m.status !== 'rejected' && m.status !== 'draft') throw new ServiceError('Nur abgelehnte Missionen lassen sich verwerfen.', 409)
  if (m.createdById !== v.id && !v.permissions.includes('mission.manage')) throw new ServiceError('Nur der Ersteller kann die Mission verwerfen.', 403)
  const files = await missionUploadIds(db, missionId)
  await db.delete(s.mission).where(eq(s.mission.id, missionId))
  await deleteUploads(db, files)
}
