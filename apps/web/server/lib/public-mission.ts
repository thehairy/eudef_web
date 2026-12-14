/**
 * Gastansicht einer Mission (/einsatz/<id>): was jeder ohne Anmeldung sehen darf.
 *
 * Nur veröffentlichte Missionen. Gezeigt werden Eckdaten, Aufstellung (Teams mit Belegung, Rollen und – wenn im
 * Baustein „Nächste Einsätze“ nicht ausgeblendet – Rufnamen), aus dem Briefing nur Feindlage, Auftrag und Absicht
 * der Führung sowie der „Ablauf des Abends“ (eigener der Mission, sonst der Standard aus demselben Baustein). Nicht dabei: Funk, Codewörter, Anlagen,
 * Einsatzunterstützung, Rückmeldungen mit Kommentar, Modset, Slot-Protokolle.
 */
import { eq, schema as s } from '@eudef/db'
import {
  blockTexts, blockTitle, briefingVars, eventTypeLabel, groupShortName, isBlockEmpty, normalizeSchedule, parseLandingOffset, resolvePlaceholders,
  missionClosed, missionRunning, scheduleTimes, slotKey, varMap, type LandingPage, type ScheduleStep,
} from '@eudef/domain'
import { briefingForViewer, guestViewer } from './briefing-visibility.ts'
import { missionImage } from './mission-cover.ts'
import { loadMaster, loadMissionState, memberNames } from './mission-data.ts'
import type { Db } from './people.ts'

export interface GuestTeam {
  key: string
  name: string
  filled: number
  total: number
  /** Rollen der Slots in Reihenfolge, ohne Wiederholungen */
  roles: string[]
  /** Belegt (true) oder frei (false) je Slot, für die Punkte */
  slots: boolean[]
  /** Rufnamen der Besetzung in Slot-Reihenfolge; leer, wenn ausgeblendet */
  names: string[]
}

/** Einstellungen der Gastansicht aus dem Baustein „Nächste Einsätze“ der veröffentlichten Landingpage */
export function guestSettings(page: LandingPage): { showNames: boolean, steps: ScheduleStep[] } {
  const b = page.blocks.find(x => x.type === 'missions')
  return {
    showNames: (b?.f.names ?? 'an') !== 'aus',
    steps: (b?.items ?? []).filter(it => it.title?.trim() && parseLandingOffset(it.at ?? '')).map(it => ({ at: it.at!, title: it.title!.trim(), text: (it.text ?? '').trim() })),
  }
}

const TIME = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit' })
const DATE = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' })

export async function guestMission(db: Db, missionId: number, page: LandingPage, now = new Date()) {
  const st = await loadMissionState(db, missionId)
  if (!st || st.m.status !== 'published') return null
  const settings = guestSettings(page)
  const master = await loadMaster(db)

  const [map] = st.m.mapId ? await db.select().from(s.catalogMap).where(eq(s.catalogMap.id, st.m.mapId)) : []
  const [brief] = await db.select({ data: s.briefing.data }).from(s.briefing).where(eq(s.briefing.missionId, missionId))

  // Wie auf der Landingpage: nur Gruppen, die an sind oder vom Zeus geöffnet wurden
  const shown = st.groups.filter(g => g.mode === 'on' || g.isOpen)
  const occupantIds = Object.values(st.assignment)
  const names = await memberNames(db, [...occupantIds, ...st.zeusIds, ...(st.m.builderId ? [st.m.builderId] : [])])
  const nameOf = (id: number | null | undefined) => (id ? names.get(id) ?? '' : '')

  const teams: GuestTeam[] = shown.map((g) => {
    const occ = g.slots.map((_, i) => st.assignment[slotKey(g.key, i)] ?? null)
    // Gäste belegen den Slot, ihr Name bleibt aber intern (keine Mitglieder, keine Zustimmung zur Anzeige)
    const taken = g.slots.map((_, i) => occ[i] !== null || st.guests[slotKey(g.key, i)] !== undefined)
    return {
      key: g.key,
      name: g.name,
      filled: taken.filter(Boolean).length,
      total: g.slots.length,
      roles: [...new Set(g.slots.map(x => master.roleName(x.roleId)))],
      slots: taken,
      names: settings.showNames ? occ.filter((x): x is number => x !== null).map(nameOf).filter(Boolean) : [],
    }
  })
  const assigned = new Set(occupantIds)
  const yes = new Set([...st.signups.entries()].filter(([, x]) => x.status === 'yes').map(([id]) => id))
  for (const id of assigned) yes.add(id)

  // Platzhalter wie [Karte] auflösen; Funk und (bei ausgeblendeten Rufnamen) Personen bleiben als Platzhalter stehen
  // Baukasten (WUN-62): nur Bausteine, die für Gäste freigegeben sind; alte Felder aus diesen neu abgeleitet
  const { briefing: b } = briefingForViewer(brief?.data ?? {}, guestViewer(st, now))
  const leads: Record<string, string> = {}
  if (settings.showNames) {
    for (const g of st.groups) {
      const i = g.slots.findIndex(x => master.roleMatch(x.roleId, /fhr|führ/i))
      leads[g.key] = i >= 0 ? nameOf(st.assignment[slotKey(g.key, i)]) : ''
    }
  }
  const vars = briefingVars({
    title: st.m.title,
    typeLabel: eventTypeLabel(st.m.type),
    map: map?.name ?? st.m.mapName,
    date: DATE.format(st.m.startsAt),
    start: TIME.format(st.m.startsAt),
    end: TIME.format(st.m.endsAt),
    up1: '',
    up2: '',
    loadout: '',
    dlcs: st.dlcIds.map(id => master.dlcs.get(id) ?? 'DLC'),
    zeus: settings.showNames ? st.zeusIds.map(nameOf) : [],
    builder: settings.showNames ? nameOf(st.m.builderId) : '',
    platoonLead: Object.entries(leads).find(([k]) => st.groups.find(g => g.key === k)?.kind === 'fuehrung' && k !== 'zeus')?.[1] ?? '',
    leads,
    ownForces: shown.map(g => groupShortName(g.name)).join(', '),
    yesCount: yes.size,
    groups: st.groups,
    briefing: { ...b, nets: {} },
  }).filter(gr => gr.title !== 'Funk')
  const vm = varMap(vars).values
  const text = (v: string | undefined) => resolvePlaceholders(v ?? '', vm).trim()

  // Eigener Ablauf der Mission, sonst der Standard aus dem Baustein
  const steps = scheduleTimes(normalizeSchedule(st.m.schedule) ?? settings.steps, st.m.startsAt, st.m.endsAt)

  return {
    id: st.m.id,
    eventNo: st.m.eventNo,
    type: st.m.type,
    typeLabel: eventTypeLabel(st.m.type),
    title: st.m.title,
    startsAt: st.m.startsAt,
    endsAt: st.m.endsAt,
    running: missionRunning(st.m, now),
    over: missionClosed(st.m, now),
    map: { name: map?.name ?? st.m.mapName, biome: map?.biome ?? '', image: missionImage(st.m.id, st.m.coverUploadId, map?.image) },
    dlcs: st.dlcIds.map(id => master.dlcs.get(id) ?? 'DLC'),
    showNames: settings.showNames,
    zeus: settings.showNames ? nameOf(st.zeusIds[0]) || null : null,
    builder: settings.showNames ? nameOf(st.m.builderId) || null : null,
    slots: { taken: teams.reduce((n, t) => n + t.filled, 0), total: teams.reduce((n, t) => n + t.total, 0) },
    yesCount: yes.size,
    teams,
    steps,
    briefing: {
      lage: text(b.feind),
      auftrag: text(b.auftrag),
      absicht: text(b.absicht),
      /** Weitere freigegebene Bausteine als Überschrift + Text (Baukasten, WUN-62) */
      more: (b.blocks ?? []).filter(x => x.on && !['feind', 'auftrag', 'absicht', 'abschnitt', 'trenner'].includes(x.t) && !isBlockEmpty(x))
        .map(x => ({ key: x.id, label: blockTitle(x), text: text(blockTexts([{ ...x, d: { ...x.d, title: '', label: '' } }]).join('\n')) }))
        .filter(x => x.text),
    },
    /** Vorschaubild der Lagekarte, nur wenn der Zeus es für Gäste freigegeben hat */
    mapPreview: b.map?.guest ? `/api/public/missions/${st.m.id}/map-preview` : null,
  }
}

export type GuestMission = NonNullable<Awaited<ReturnType<typeof guestMission>>>
