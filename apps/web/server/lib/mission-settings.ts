/**
 * Adminpanel › Missionen › Einstellungen (setting 'missions'): Standardzeiten der UPs relativ zum Missionsbeginn
 * , die Slot-Sperre ab Missionsbeginn und das Missionsende (automatisch abschließen). Bearbeiten mit „Alle Missionen verwalten“.
 */
import { eq, schema as s } from '@eudef/db'
import { MISSION_SETTING, missionSettingsErrors, type MissionSettings, normalizeMissionSettings } from '@eudef/domain'
import { type Actor, ServiceError } from './member-admin.ts'
import type { Db } from './people.ts'

export async function loadMissionSettings(db: Db): Promise<MissionSettings> {
  const [row] = await db.select({ value: s.setting.value }).from(s.setting).where(eq(s.setting.key, MISSION_SETTING)).limit(1)
  return normalizeMissionSettings(row?.value)
}

export async function saveMissionSettings(db: Db, actor: Actor, input: MissionSettings): Promise<MissionSettings> {
  const errors = missionSettingsErrors(input)
  if (errors.length) throw new ServiceError(errors.join(' '), 400)
  const value: MissionSettings = { up1Before: input.up1Before, up2Before: input.up2Before, lockSlotsWhenRunning: input.lockSlotsWhenRunning, autoClose: input.autoClose, autoCloseAfter: input.autoCloseAfter }
  await db.insert(s.setting).values({ key: MISSION_SETTING, value, updatedById: actor.id })
    .onDuplicateKeyUpdate({ set: { value, updatedById: actor.id } })
  await db.insert(s.auditLog).values({ actorId: actor.id, action: 'missions.settings', entity: 'setting', entityId: MISSION_SETTING, data: { ...value } })
  return value
}
