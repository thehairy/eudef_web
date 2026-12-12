/**
 * Vergangene Missionen und Events für aar.spec.ts über die echte Server-Logik (createMission, takeSlot, publishAar):
 * Lagezeus ist Hauptzeus, Grenadier und Feldscher sind geslottet, Späher kommt im AAR dazu. Nur erfundene Namen.
 */
import { eq, inArray, like, schema as s, type Database, type StoredGroup } from '@eudef/db'
import { publishAar } from '../../../server/lib/aar.ts'
import { takeSlot } from '../../../server/lib/mission-actions.ts'
import { createMission } from '../../../server/lib/mission-create.ts'
import { loadMissionState } from '../../../server/lib/mission-data.ts'
import { callsignOf, type PersonKey } from './fixtures.ts'

const KEYS: PersonKey[] = ['marshal', 'grenadier', 'medic', 'scout']

async function memberId(db: Database, key: PersonKey, variant: 1 | 2) {
  const [m] = await db.select({ id: s.member.id }).from(s.member).where(eq(s.member.callsign, callsignOf(key, variant)))
  if (!m) throw new Error(`Testperson ${key} fehlt – erst zurücksetzen`)
  return m.id
}

export interface AarMission { id: number, title: string, operationId: number | null, ids: Record<string, number> }

/** Mission „E2E-AAR-{name} {variant}“, gestern 19:00–22:00; mit `publish` gleich samt AAR (Feldscher fehlt unentschuldigt) */
export async function seedAarMission(db: Database, variant: 1 | 2, name: string, opts: { publish?: boolean } = {}): Promise<AarMission> {
  const title = `E2E-AAR-${name} ${variant}`
  const ids: Record<string, number> = {}
  for (const k of KEYS) ids[k] = await memberId(db, k, variant)
  const people = KEYS.map(k => ids[k]!)
  // Alle früheren AAR-Events dieser Variante entfernen, damit Stunden und Feedback-Pflicht nur aus diesem Test stammen
  await db.delete(s.operation).where(like(s.operation.title, `E2E-AAR-% ${variant}`))
  await db.delete(s.mission).where(like(s.mission.title, `E2E-AAR-% ${variant}`))
  await db.delete(s.specialTime).where(inArray(s.specialTime.memberId, people))
  await db.delete(s.personFeedback).where(inArray(s.personFeedback.toMemberId, people))
  await db.delete(s.trainingBooking).where(like(s.trainingBooking.title, `E2E-AAR-% ${variant}%`))

  const [role] = await db.select({ id: s.role.id, areaId: s.role.areaId }).from(s.role).where(eq(s.role.slug, 'e2e-schuetze'))
  const [hz] = await db.select({ id: s.role.id }).from(s.role).where(eq(s.role.slug, 'e2e-hauptzeus'))
  const slot = (roleId: number): StoredGroup['slots'][number] => ({ roleId, areaId: role!.areaId, condition: null, squadKey: '', fixedMemberId: null, buddyTeam: null, note: '', dlcIds: [] })
  const groups: StoredGroup[] = [
    { key: 'zeus', name: 'Zeus', kind: 'fuehrung', side: '', mode: 'on', isOpen: false, note: '', squads: [], slots: [slot(hz!.id)] },
    { key: 'alpha', name: 'Alpha', kind: 'gruppe', side: 'BLUFOR', mode: 'on', isOpen: false, note: '', squads: [], slots: [slot(role!.id), slot(role!.id), slot(role!.id)] },
  ]
  for (const k of ['grenadier', 'medic', 'scout'] as const) {
    await db.insert(s.unlock).values({ memberId: ids[k]!, roleId: role!.id, level: 'X' }).onDuplicateKeyUpdate({ set: { level: 'X' } })
  }
  const d = new Date(Date.now() + 20 * 864e5)
  const date = d.toISOString().slice(0, 10)
  const marshal = { id: ids.marshal!, callsign: callsignOf('marshal', variant), permissions: ['mission.create', 'mission.training', 'mission.drill'] }
  const r = await createMission(db, marshal, {
    type: 'main_event', title, date, start: '19:00', end: '22:00', mapId: null, mapName: 'E2E-Insel', loadoutId: null, dlcIds: [],
    zeusIds: [ids.marshal!], builderId: ids.marshal!, teamSetId: null, groups, limitsOverridden: false,
  })
  await takeSlot(db, { id: ids.grenadier!, callsign: '', permissions: [] }, r.id, 'alpha:0')
  await takeSlot(db, { id: ids.medic!, callsign: '', permissions: [] }, r.id, 'alpha:1')
  // Zuletzt vergangenes 19:00–22:00 Berlin: heute ab 22 Uhr, sonst gestern. So liegt das Ende immer weniger als
  // 24 h zurück und die AAR-Frist ist noch offen (sonst scheitert die Fristprüfung zwischen 22 und 24 Uhr).
  const berlin = (d: Date) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' }).format(d)
  const nowB = berlin(new Date())
  const y = Number(nowB.slice(11, 13)) >= 22 ? nowB.slice(0, 10) : berlin(new Date(Date.now() - 864e5)).slice(0, 10)
  const off = new Date(`${y}T12:00:00Z`).toLocaleString('en-US', { timeZone: 'Europe/Berlin', hour: '2-digit', hourCycle: 'h23' }) === '13' ? 1 : 2
  const endsAt = new Date(`${y}T${String(22 - off).padStart(2, '0')}:00:00Z`)
  // Beendet (closedAt): erst dann öffnet der AAR
  await db.update(s.mission).set({ startsAt: new Date(`${y}T${String(19 - off).padStart(2, '0')}:00:00Z`), endsAt, closedAt: endsAt }).where(eq(s.mission.id, r.id))
  if (!opts.publish) return { id: r.id, title, operationId: null, ids }

  const st = (await loadMissionState(db, r.id))!
  const res = await publishAar(db, { ...marshal, permissions: ['mission.manage'] }, r.id, {
    result: 'partial', summary: 'E2E-Zusammenfassung: Brücke gehalten.', timeline: [{ time: '19:30', text: 'E2E-Phase 1' }], start: '19:00', end: '22:00', factor: '1',
    seats: [
      { memberId: ids.marshal!, slotId: st.slotIdOf.get('zeus:0')!, newSlot: null, areaId: null, from: '', to: '' },
      { memberId: ids.grenadier!, slotId: st.slotIdOf.get('alpha:0')!, newSlot: null, areaId: null, from: '', to: '' },
      { memberId: ids.scout!, slotId: st.slotIdOf.get('alpha:2')!, newSlot: null, areaId: null, from: '', to: '' },
    ],
    absences: [], extraTraining: [], pronounce: [],
  })
  return { id: r.id, title, operationId: res.operationId, ids }
}
