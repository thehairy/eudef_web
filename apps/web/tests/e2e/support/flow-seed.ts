/**
 * Missionen für missions-flow.spec.ts über die echte Server-Logik (createMission, setSignup), damit Genehmigung,
 * Hauptzeus-Slot und Ereignisse wie im Betrieb entstehen. Nur erfundene Namen mit Präfix „E2E“.
 */
import { and, eq, inArray, isNull, like, notInArray, schema as s, type Database, type StoredGroup } from '@eudef/db'
import type { EventType, UnlockCode } from '@eudef/domain'
import { createMission } from '../../../server/lib/mission-create.ts'
import { callsignOf, type PersonKey } from './fixtures.ts'

export const E2E_DLC = 'E2E-DLC'

async function memberId(db: Database, key: PersonKey, variant: 1 | 2) {
  const [m] = await db.select({ id: s.member.id }).from(s.member).where(eq(s.member.callsign, callsignOf(key, variant)))
  if (!m) throw new Error(`Testperson ${key} fehlt – erst zurücksetzen`)
  return m.id
}

/** Gemeinsame Zeile holen oder anlegen; legt ein paralleler Test sie gleichzeitig an, gewinnt dessen Zeile */
async function one<T extends { id: number }>(rows: () => Promise<T[]>, create: () => Promise<[{ insertId: number }, unknown]>) {
  const found = (await rows())[0]
  if (found) return found.id
  try {
    return (await create())[0].insertId
  }
  catch (e) {
    const again = (await rows())[0]
    if (again) return again.id
    throw e
  }
}

export interface FlowMission { id: number, title: string }

/**
 * Mission „E2E-{name} {variant}“ mit Verwalter als Hauptzeus und Missionsbauer: Alpha (Seite, Kommentar, Trupp,
 * Buddyteam), Bravo (öffnet erst, wenn Alpha voll ist), Sierra bei Bedarf; Mission setzt ein DLC voraus.
 * `pending`: ein Slot bucht auf einen anderen Bereich → wartet auf Genehmigung.
 */
export async function seedFlowMission(db: Database, variant: 1 | 2, name: string, opts: { type?: EventType, pending?: boolean, days?: number, creator?: PersonKey, levels?: Partial<Record<'rookie' | 'private', UnlockCode>> } = {}): Promise<FlowMission> {
  const title = `E2E-${name} ${variant}`
  await db.delete(s.mission).where(like(s.mission.title, `${title}%`))
  const admin = await memberId(db, 'admin', variant)
  const creator = opts.creator ? await memberId(db, opts.creator, variant) : admin
  const [role] = await db.select({ id: s.role.id, areaId: s.role.areaId }).from(s.role).where(eq(s.role.slug, 'e2e-schuetze'))
  const [hz] = await db.select({ id: s.role.id }).from(s.role).where(eq(s.role.slug, 'e2e-hauptzeus'))
  const otherArea = await one(() => db.select({ id: s.area.id }).from(s.area).where(eq(s.area.code, 'E2E2')),
    () => db.insert(s.area).values({ code: 'E2E2', name: 'E2E-Unterstützung', color: '#777777' }))
  const dlc = await one(() => db.select({ id: s.catalogDlc.id }).from(s.catalogDlc).where(eq(s.catalogDlc.name, E2E_DLC)),
    () => db.insert(s.catalogDlc).values({ name: E2E_DLC, sort: 999 }))
  const slot = (extra: Partial<StoredGroup['slots'][number]> = {}): StoredGroup['slots'][number] => ({
    roleId: role!.id, areaId: role!.areaId, condition: null, squadKey: '', fixedMemberId: null, buddyTeam: null, note: '', dlcIds: [], ...extra,
  })
  const groups: StoredGroup[] = [
    { key: 'zeus', name: 'Zeus', kind: 'fuehrung', side: '', mode: 'on', isOpen: false, note: '', squads: [], slots: [slot({ roleId: hz!.id })] },
    {
      key: 'alpha',
      name: 'Alpha',
      kind: 'gruppe',
      side: 'BLUFOR',
      mode: 'on',
      isOpen: false,
      note: 'E2E-Gruppenkommentar',
      squads: [{ key: 'A', name: 'Trupp 1', note: 'E2E-Truppkommentar' }],
      slots: [slot({ squadKey: 'A', buddyTeam: 1, note: 'E2E-Slotkommentar' }), slot({ squadKey: 'A', buddyTeam: 1, areaId: opts.pending ? otherArea : role!.areaId })],
    },
    { key: 'bravo', name: 'Bravo', kind: 'gruppe', side: 'OPFOR', mode: 'on', isOpen: false, note: '', squads: [], slots: [slot({ condition: { k: 'full', teams: ['alpha'] } })] },
    { key: 'sierra', name: 'Sierra', kind: 'unterstuetzung', side: 'BLUFOR', mode: 'on_demand', isOpen: false, note: '', squads: [], slots: [slot()] },
  ]
  // Kadett und Flieger haben die Freigabe für den Testschützen (Zufallsslot braucht eine Freigabe)
  for (const k of ['rookie', 'private'] as const) {
    const [p] = await db.select({ id: s.member.id }).from(s.member).where(eq(s.member.callsign, callsignOf(k, variant)))
    const level = opts.levels?.[k] ?? 'X'
    if (p) await db.insert(s.unlock).values({ memberId: p.id, roleId: role!.id, level }).onDuplicateKeyUpdate({ set: { level } })
  }
  const d = new Date(Date.now() + (opts.days ?? 30) * 24 * 3600_000)
  const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  const r = await createMission(db, { id: creator, callsign: callsignOf(opts.creator ?? 'admin', variant), permissions: ['mission.create', 'mission.training', 'mission.drill'] }, {
    type: opts.type ?? 'main_event',
    title,
    date,
    start: '19:00',
    end: '22:00',
    mapId: null,
    mapName: 'E2E-Insel',
    loadoutId: null,
    dlcIds: [dlc],
    zeusIds: [admin],
    builderId: admin,
    teamSetId: null,
    groups,
    limitsOverridden: false,
    training: opts.type === 'training' ? { areaId: role!.areaId, trainerId: admin, contents: ['E2E-Inhalt Funk'] } : null,
  })
  return { id: r.id, title }
}

/** Reste eines abgebrochenen Verwaltungs-Laufs entfernen (Wegwerfvorlage, E2E-Rolle und Regeln, die nur auf sie zielten) */
export async function cleanAdminLeftovers(db: Database, variant: string) {
  await db.delete(s.teamSet).where(eq(s.teamSet.name, `E2E-Wegwerfvorlage ${variant}`))
  await db.delete(s.slotGroup).where(and(eq(s.slotGroup.name, `E2E-Preset ${variant}`), isNull(s.slotGroup.teamSetId), isNull(s.slotGroup.missionId)))
  await db.delete(s.catalogMap).where(eq(s.catalogMap.name, `E2E-Wegwerfkarte ${variant}`))
  await db.delete(s.catalogLoadout).where(eq(s.catalogLoadout.name, `E2E-Loadout ${variant}`))
  const roles = await db.select({ id: s.role.id }).from(s.role).where(eq(s.role.name, `E2E-Rolle ${variant}`))
  if (!roles.length) return
  await db.delete(s.role).where(inArray(s.role.id, roles.map(r => r.id)))
  const withTargets = (await db.selectDistinct({ id: s.unlockRuleTarget.ruleId }).from(s.unlockRuleTarget)).map(r => r.id)
  await db.delete(s.unlockRule).where(withTargets.length ? notInArray(s.unlockRule.id, withTargets) : undefined)
}
