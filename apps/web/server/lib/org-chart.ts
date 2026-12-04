/**
 * 03.1 Organigramm und 03.2 OEs: füllt sich aus den Dienstposten der Mitglieder (MG-12 bis MG-18).
 */
import { asc, schema as s } from '@eudef/db'
import { compareByRank } from '@eudef/domain'
import { type Db, loadOrgUnits, loadPeople, loadRanks, orgUnitView, type Person, type RankTable, rankView, today } from './people.ts'

function holderView(p: Person, ranks: RankTable) {
  return { id: p.id, callsign: p.callsign, rank: rankView(p.rankId ? ranks.byId.get(p.rankId) : null) }
}

export async function orgChart(db: Db, now = new Date()) {
  const ranks = await loadRanks(db)
  const [people, departments, sections, slots, units, posts] = await Promise.all([
    loadPeople(db, { ranks, today: today(now) }),
    db.select().from(s.orgDepartment).orderBy(asc(s.orgDepartment.sort), asc(s.orgDepartment.id)),
    db.select().from(s.orgSection).orderBy(asc(s.orgSection.sort), asc(s.orgSection.id)),
    db.select().from(s.orgPostSlot).orderBy(asc(s.orgPostSlot.sort), asc(s.orgPostSlot.id)),
    loadOrgUnits(db),
    db.select({ id: s.post.id, name: s.post.name }).from(s.post),
  ])
  const active = people.filter(p => !p.dischargedOn).sort(compareByRank)
  const holdersOf = (postId: number) => active.filter(p => p.postIds.includes(postId)).map(p => holderView(p, ranks))
  const postName = new Map(posts.map(p => [p.id, p.name]))
  const slotView = (sl: typeof slots[number]) => {
    const holders = holdersOf(sl.postId)
    return { postId: sl.postId, post: postName.get(sl.postId) ?? '', title: sl.title || postName.get(sl.postId) || '', target: sl.target, holders, vacant: sl.target > 0 && holders.length === 0 }
  }

  return departments.map(d => ({
    id: d.id,
    kind: d.kind,
    code: d.code,
    staffCode: d.staffCode,
    name: d.name,
    echelon: d.echelon,
    lead: slots.filter(sl => sl.departmentId === d.id && !sl.sectionId).map(slotView),
    sections: sections.filter(sec => sec.departmentId === d.id).map(sec => ({
      id: sec.id,
      name: sec.name,
      slots: slots.filter(sl => sl.sectionId === sec.id).map(slotView),
    })),
    // Abteilung „Züge / OEs“: je OE eine Einheit mit ihrem Leiter-Posten; „Ohne Zuordnung“ fehlt (MG-18)
    units: d.kind === 'oe'
      ? units.filter(u => u.kind !== 'unassigned').map((u) => {
          const holders = u.leadPostId ? holdersOf(u.leadPostId) : []
          return {
            ...orgUnitView(u)!,
            leadPost: u.leadPostId ? postName.get(u.leadPostId) ?? null : null,
            lead: holders,
            vacant: !!u.leadPostId && holders.length === 0,
            strength: active.filter(p => p.orgUnitId === u.id).length,
          }
        })
      : [],
  }))
}

export type OrgChart = Awaited<ReturnType<typeof orgChart>>

/** OE-Kacheln: Leitung, Stärke, Aktive, Anteil Aktiver (MG-15) */
export async function orgUnitTiles(db: Db, now = new Date()) {
  const ranks = await loadRanks(db)
  const [people, units, posts] = await Promise.all([
    loadPeople(db, { ranks, today: today(now) }),
    loadOrgUnits(db),
    db.select({ id: s.post.id, name: s.post.name }).from(s.post),
  ])
  const unassigned = units.find(u => u.kind === 'unassigned')
  const current = people.filter(p => !p.dischargedOn)
  return units.map((u) => {
    const members = current.filter(p => (p.orgUnitId ?? unassigned?.id) === u.id)
    const activeCount = members.filter(p => p.status === 'Aktiv').length
    const lead = u.leadPostId ? current.filter(p => p.postIds.includes(u.leadPostId!)).sort(compareByRank).map(p => holderView(p, ranks)) : []
    return {
      ...orgUnitView(u)!,
      leadPost: u.leadPostId ? posts.find(p => p.id === u.leadPostId)?.name ?? null : null,
      lead,
      strength: members.length,
      active: activeCount,
      share: members.length ? activeCount / members.length : 0,
    }
  })
}
