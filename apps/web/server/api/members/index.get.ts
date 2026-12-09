import { inactiveWork } from '../../lib/member-activity'
import { presenceOf } from '../../lib/presence'
import { candidates, memberList, openClaims, openLeaveRequests, loadOrgUnits, orgUnitView } from '../../lib/people'

/**
 * 03 Mitglieder (MG-01): Liste für alle Mitglieder, dazu die Arbeitsbereiche je nach Recht:
 * Anwärter aufnehmen, Urlaubsanträge, Discord-Zuordnungen (MG-04, MG-05, MG-07), Inaktive anschreiben.
 */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const db = useDb()
  const can = (k: Parameters<typeof auth.permissions.includes>[0]) => auth.permissions.includes(k)
  const [rows, units, presence] = await Promise.all([memberList(db), loadOrgUnits(db), presenceOf(db)])
  return {
    rows: rows.map((r) => {
      const p = presence.get(r.id)
      return { ...r, presence: p?.state ?? 'offline', lastSeenAt: p?.lastSeenAt ?? null, idleSince: p?.lastActiveAt ?? null }
    }),
    orgUnits: units.map(u => orgUnitView(u)!),
    work: {
      onboard: can('member.onboard') ? { candidates: await candidates(db) } : null,
      leave: can('person.leave') ? await openLeaveRequests(db) : null,
      claims: can('person.discord') ? await openClaims(db) : null,
      inactive: can('person.activity') ? await inactiveWork(db) : null,
    },
  }
})
