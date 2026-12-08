import { loadMaster } from '../../../lib/mission-data'
import { loadRotationSettings } from '../../../lib/slot-rotation'

/** Slot-Rotation: Regeln samt Rollen und Bereichen für die Auswahl (mit „Alle Missionen verwalten“) */
export default defineEventHandler(async (event) => {
  await requirePermission(event, 'mission.manage')
  const db = useDb()
  const [settings, master] = await Promise.all([loadRotationSettings(db), loadMaster(db)])
  return {
    settings,
    roles: master.roleList.filter(r => !r.disabled).map(r => ({ id: r.id, name: r.name, areaId: r.areaId, lead: master.leadRoleIds.has(r.id) })),
    areas: master.areas.map(a => ({ id: a.id, code: a.code, name: a.name })),
  }
})
