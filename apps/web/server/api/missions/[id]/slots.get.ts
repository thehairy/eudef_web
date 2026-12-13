import { and, eq, isNull, loadSlotList, schema as s } from '@eudef/db'
import { hasUnlock, LIMITS_FREE_KEY, limitsAdvisory } from '@eudef/domain'
import { ASSIGN_ANY } from '../../../lib/mission-actions'
import { canManageMission, loadMaster, loadMissionState, loadUnlockCodes } from '../../../lib/mission-data'

/**
 * Rohdaten der Slotliste für den Zeus-Editor. Für die Leitung ohne „Ohne Freigabe einteilen“ zusätzlich je Rolle,
 * wen sie einteilen darf (wer eine Freigabe hat).
 */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const db = useDb()
  const st = await loadMissionState(db, idParam(event))
  if (!st) throw createError({ statusCode: 404, statusMessage: 'Mission nicht gefunden' })
  const v = viewerOf(auth)
  const groups = await loadSlotList(db, { missionId: st.m.id })
  let assignable: Record<number, number[]> | null = null
  if (!v.permissions.includes(ASSIGN_ANY) && canManageMission(st, { memberId: v.id, permissions: v.permissions })) {
    const master = await loadMaster(db)
    const members = (await db.select({ id: s.member.id }).from(s.member).where(and(eq(s.member.kind, 'person'), isNull(s.member.dischargedOn)))).map(r => r.id)
    const codeOf = await loadUnlockCodes(db, master, members, { at: st.m.startsAt })
    const roles = [...new Set(groups.flatMap(g => g.slots.map(x => x.roleId)))]
    assignable = Object.fromEntries(roles.map(r => [r, members.filter(m => hasUnlock(codeOf(m, r)))]))
  }
  return { groups, limitsAdvisory: limitsAdvisory(st.m.type), limitsOverridden: st.m.limitsOverridden, limitsFree: st.m.limitsFree, limitsFreeApproved: !!st.approval?.approvedKeys.includes(LIMITS_FREE_KEY), assignment: st.assignment, assignable }
})
