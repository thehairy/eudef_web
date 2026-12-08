/**
 * Slot-Rotation gegen Dauerbesetzung (setting 'slotRotation', Adminpanel › Missionen › Einstellungen):
 * Einstellungen lesen/speichern und die Serien der Mitglieder aus den Slots vergangener Missionen bilden.
 * Ohne Nitro-Abhängigkeiten, damit Vitest es gegen MySQL prüfen kann.
 */
import { and, desc, eq, gte, inArray, lt, ne, schema as s } from '@eudef/db'
import {
  type EventType, groupShortName, isZeusGroup, normalizeRotationSettings, ROTATION_SETTING, type RotationHistoryEntry, type RotationHit,
  rotationHit, rotationSettingsErrors, type RotationSettings, rotationSlotOf, rotationText, toBerlin,
} from '@eudef/domain'
import type { MissionMaster, MissionState } from './mission-data.ts'
import { type Actor, ServiceError } from './member-admin.ts'
import type { Db } from './people.ts'

export async function loadRotationSettings(db: Db): Promise<RotationSettings> {
  const [row] = await db.select({ value: s.setting.value }).from(s.setting).where(eq(s.setting.key, ROTATION_SETTING)).limit(1)
  return normalizeRotationSettings(row?.value)
}

export async function saveRotationSettings(db: Db, actor: Actor, input: RotationSettings): Promise<RotationSettings> {
  const value = normalizeRotationSettings(input)
  const errors = rotationSettingsErrors(value)
  if (errors.length) throw new ServiceError(errors.join(' '), 400)
  await db.insert(s.setting).values({ key: ROTATION_SETTING, value, updatedById: actor.id })
    .onDuplicateKeyUpdate({ set: { value, updatedById: actor.id } })
  await db.insert(s.auditLog).values({ actorId: actor.id, action: 'missions.rotation', entity: 'setting', entityId: ROTATION_SETTING, data: { enabled: value.enabled, rules: value.rules.length } })
  return value
}

/** Rückblick: höchstens ein Jahr bzw. 200 Missionen */
const LOOKBACK_MS = 365 * 864e5
const LOOKBACK_MISSIONS = 200

/**
 * Verlauf je Mitglied (neueste zuerst): alle Missionen, die vor dieser begonnen haben und schon begonnen haben,
 * mit dem Slot, den das Mitglied dort (noch) hatte. Abgesagte Missionen und Entwürfe zählen nicht.
 */
export async function loadRotationHistory(db: Db, st: Pick<MissionState, 'm'>, memberIds: readonly number[], master: Pick<MissionMaster, 'leadRoleIds'>, now: Date, types: readonly EventType[]) {
  const out = new Map<number, RotationHistoryEntry[]>()
  const ids = [...new Set(memberIds)]
  if (!ids.length || !types.length) return out
  const before = new Date(Math.min(st.m.startsAt.getTime(), now.getTime()))
  const missions = await db.select({ id: s.mission.id, type: s.mission.type }).from(s.mission)
    .where(and(
      inArray(s.mission.status, ['published', 'ended']),
      inArray(s.mission.type, [...types]),
      lt(s.mission.startsAt, before),
      gte(s.mission.startsAt, new Date(before.getTime() - LOOKBACK_MS)),
      ne(s.mission.id, st.m.id),
    ))
    .orderBy(desc(s.mission.startsAt), desc(s.mission.id)).limit(LOOKBACK_MISSIONS)
  if (!missions.length) return out
  const rows = await db.select({
    missionId: s.slotAssignment.missionId,
    memberId: s.slotAssignment.memberId,
    zeusConfirmedAt: s.slotAssignment.zeusConfirmedAt,
    roleId: s.slot.roleId,
    areaId: s.slot.areaId,
    squadKey: s.slot.squadKey,
    fixedMemberId: s.slot.fixedMemberId,
    groupKey: s.slotGroup.key,
    groupName: s.slotGroup.name,
    groupKind: s.slotGroup.kind,
  }).from(s.slotAssignment)
    .innerJoin(s.slot, eq(s.slot.id, s.slotAssignment.slotId))
    .innerJoin(s.slotGroup, eq(s.slotGroup.id, s.slot.groupId))
    .where(and(inArray(s.slotAssignment.missionId, missions.map(x => x.id)), inArray(s.slotAssignment.memberId, ids)))
  const byKey = new Map(rows.map(r => [`${r.missionId}:${r.memberId}`, r]))
  for (const id of ids) {
    out.set(id, missions.map((m) => {
      const r = byKey.get(`${m.id}:${id}`)
      return {
        type: m.type,
        slot: r
          ? {
              team: groupShortName(r.groupName),
              roleId: r.roleId,
              areaId: r.areaId,
              groupKind: r.groupKind,
              leadSquad: r.squadKey === 'L',
              zeusGroup: isZeusGroup({ key: r.groupKey, name: r.groupName }),
              leadRole: master.leadRoleIds.has(r.roleId),
              fixed: r.fixedMemberId === id,
              zeusAssigned: !!r.zeusConfirmedAt,
            }
          : null,
      }
    }))
  }
  return out
}

const pad = (x: number) => String(x).padStart(2, '0')
export function rotationDate(d: Date) {
  const t = toBerlin(d)
  return `${pad(t.day)}.${pad(t.month)}. ${pad(t.hour)}:${pad(t.minute)} Uhr`
}

export type RotationLookup = (memberId: number, key: string) => (RotationHit & { text: string }) | null

/**
 * Rotation für eine Mission und die genannten Mitglieder; undefined, wenn sie aus ist oder für diese Eventart
 * keine Regel greift. Ergebnisse werden je Mitglied und Slot zwischengespeichert.
 */
export async function loadRotation(db: Db, st: MissionState, master: MissionMaster, memberIds: readonly number[], now: Date): Promise<RotationLookup | undefined> {
  const settings = await loadRotationSettings(db)
  const rules = settings.rules.filter(r => r.enabled && r.eventTypes.includes(st.m.type))
  if (!settings.enabled || !rules.length) return undefined
  const types = [...new Set(rules.flatMap(r => r.eventTypes))]
  const history = await loadRotationHistory(db, st, memberIds, master, now, types)
  const zeusAssigned = new Set(st.assignments.filter(a => a.zeusConfirmed).map(a => `${a.key}:${a.memberId}`))
  const ctx = {
    settings: { enabled: true, rules },
    missionType: st.m.type,
    opensAt: st.m.signupOpensAt ?? st.m.publishedAt,
    now,
    roleName: master.roleName,
    areaName: master.areaName,
  }
  const cache = new Map<string, (RotationHit & { text: string }) | null>()
  return (memberId, key) => {
    const ck = `${memberId}|${key}`
    if (cache.has(ck)) return cache.get(ck)!
    const h = history.get(memberId)
    const target = h ? rotationSlotOf(st.groups, key, memberId, { leadRoleIds: master.leadRoleIds, zeusAssigned: zeusAssigned.has(`${key}:${memberId}`) }) : null
    // Vom Zeus eingeteilt: keine Folge auf diesem Slot
    const hit = target && !target.zeusAssigned ? rotationHit(ctx, target, h!) : null
    const res = hit ? { ...hit, text: rotationText(hit, rotationDate) } : null
    cache.set(ck, res)
    return res
  }
}
