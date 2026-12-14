import { type BlockViewer, type Briefing, type BriefingBlock, blocksForViewer, isZeusGroup, normalizeBriefing, parseSlotKey, slotRadioRole } from '@eudef/domain'
import { eq, schema as s } from '@eudef/db'
import { canManageMission, loadMissionState, type MissionState } from './mission-data.ts'
import type { Db } from './people.ts'

/**
 * Sichtbarkeit je Baustein (WUN-62): wer was im Briefing sieht.
 * Leitung (Zeus, Missionsbauer, „Alle Missionen verwalten“, nach dem Ende „Events bearbeiten“) sieht alles und bekommt die Markierung im Client.
 * Teilnehmer = Ja/Später gemeldet oder im Slot; Führung = Führungsgruppe oder Team-/Truppführer-Slot.
 */
export function blockViewerOf(st: Pick<MissionState, 'm' | 'zeusIds' | 'groups' | 'assignment' | 'signups' | 'ups'>, v: { memberId: number, permissions: readonly string[] }, now = new Date()): BlockViewer {
  // Wer das Briefing speichern darf, muss alle Bausteine bekommen (sonst gingen verborgene beim Speichern verloren)
  const all = canManageMission(st, v) || (st.m.status === 'ended' && v.permissions.includes('event.edit'))
  const myKey = Object.entries(st.assignment).find(([, id]) => id === v.memberId)?.[0] ?? null
  const p = myKey ? parseSlotKey(myKey) : null
  const g = p ? st.groups.find(x => x.key === p.group) : undefined
  const leadGroup = !!g && g.kind === 'fuehrung' && !isZeusGroup(g)
  const leadSlot = !!g && !!p && ['lead', 'squadLead'].includes(slotRadioRole(g, p.index))
  const signup = st.signups.get(v.memberId)?.status
  return {
    guest: false,
    all,
    participant: !!myKey || signup === 'yes' || signup === 'later',
    lead: leadGroup || leadSlot,
    team: g?.key ?? null,
    allTeams: leadGroup,
    now,
    ups: st.ups,
    startsAt: st.m.startsAt,
  }
}

/** Gast in der öffentlichen Ansicht */
export function guestViewer(st: Pick<MissionState, 'm' | 'ups'>, now = new Date()): BlockViewer {
  return { guest: true, all: false, participant: false, lead: false, team: null, allTeams: false, now, ups: st.ups, startsAt: st.m.startsAt }
}

const refsOf = (b: BriefingBlock) => [...(b.d.att ? [b.d.att] : []), ...(b.d.atts ?? [])]

/**
 * Briefing für einen Betrachter: verborgene Bausteine fallen weg, die alten Felder werden aus dem Rest neu abgeleitet,
 * die Lagekarte fehlt, wenn ihr Baustein verborgen ist. `hiddenRefs` = Anlagen (Upload-IDs), die nur verborgene Bausteine zeigen.
 */
export function briefingForViewer(raw: unknown, w: BlockViewer): { briefing: Briefing, withheld: string[], hiddenRefs: Set<number> } {
  const full = normalizeBriefing(raw ?? {})
  if (!full.blocks || w.all) return { briefing: full, withheld: [], hiddenRefs: new Set() }
  const { blocks, withheld } = blocksForViewer(full.blocks, w)
  const shown = new Set(blocks.flatMap(refsOf))
  const hiddenRefs = new Set(full.blocks.filter(b => !blocks.includes(b)).flatMap(refsOf).filter(r => !shown.has(r)))
  const b = normalizeBriefing({ ...(raw && typeof raw === 'object' ? raw : {}), blocks })
  if (withheld.includes('karte')) delete b.map
  if (withheld.includes('lesen')) delete b.reading
  return { briefing: b, withheld, hiddenRefs }
}

/** Anlagen (Upload-IDs), die ein Mitglied nicht abrufen darf, weil nur verborgene Bausteine sie zeigen */
export async function hiddenRefsFor(db: Db, missionId: number, v: { memberId: number, permissions: readonly string[] }): Promise<Set<number>> {
  const [brief] = await db.select({ data: s.briefing.data }).from(s.briefing).where(eq(s.briefing.missionId, missionId))
  if (!Array.isArray((brief?.data as { blocks?: unknown } | undefined)?.blocks)) return new Set()
  const st = await loadMissionState(db, missionId)
  return st ? briefingForViewer(brief!.data, blockViewerOf(st, v)).hiddenRefs : new Set()
}
