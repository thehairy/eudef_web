import { l as loadRanks, c as loadPeople, t as today, a as loadOrgUnits, d as compareByRank, w as orgUnitView, x as rankView } from './people.mjs';
import { o as orgDepartment, a as orgSection, b as orgPostSlot, p as post } from './db.mjs';
import { asc } from 'drizzle-orm';

function holderView(p, ranks) {
  return { id: p.id, callsign: p.callsign, rank: rankView(p.rankId ? ranks.byId.get(p.rankId) : null) };
}
async function orgChart(db, now = /* @__PURE__ */ new Date()) {
  const ranks = await loadRanks(db);
  const [people, departments, sections, slots, units, posts] = await Promise.all([
    loadPeople(db, { ranks, today: today(now) }),
    db.select().from(orgDepartment).orderBy(asc(orgDepartment.sort), asc(orgDepartment.id)),
    db.select().from(orgSection).orderBy(asc(orgSection.sort), asc(orgSection.id)),
    db.select().from(orgPostSlot).orderBy(asc(orgPostSlot.sort), asc(orgPostSlot.id)),
    loadOrgUnits(db),
    db.select({ id: post.id, name: post.name }).from(post)
  ]);
  const active = people.filter((p) => !p.dischargedOn).sort(compareByRank);
  const holdersOf = (postId) => active.filter((p) => p.postIds.includes(postId)).map((p) => holderView(p, ranks));
  const postName = new Map(posts.map((p) => [p.id, p.name]));
  const slotView = (sl) => {
    var _a;
    const holders = holdersOf(sl.postId);
    return { postId: sl.postId, post: (_a = postName.get(sl.postId)) != null ? _a : "", title: sl.title || postName.get(sl.postId) || "", target: sl.target, holders, vacant: sl.target > 0 && holders.length === 0 };
  };
  return departments.map((d) => ({
    id: d.id,
    kind: d.kind,
    code: d.code,
    staffCode: d.staffCode,
    name: d.name,
    echelon: d.echelon,
    lead: slots.filter((sl) => sl.departmentId === d.id && !sl.sectionId).map(slotView),
    sections: sections.filter((sec) => sec.departmentId === d.id).map((sec) => ({
      id: sec.id,
      name: sec.name,
      slots: slots.filter((sl) => sl.sectionId === sec.id).map(slotView)
    })),
    // Abteilung „Züge / OEs“: je OE eine Einheit mit ihrem Leiter-Posten; „Ohne Zuordnung“ fehlt (MG-18)
    units: d.kind === "oe" ? units.filter((u) => u.kind !== "unassigned").map((u) => {
      var _a;
      const holders = u.leadPostId ? holdersOf(u.leadPostId) : [];
      return {
        ...orgUnitView(u),
        leadPost: u.leadPostId ? (_a = postName.get(u.leadPostId)) != null ? _a : null : null,
        lead: holders,
        vacant: !!u.leadPostId && holders.length === 0,
        strength: active.filter((p) => p.orgUnitId === u.id).length
      };
    }) : []
  }));
}
async function orgUnitTiles(db, now = /* @__PURE__ */ new Date()) {
  const ranks = await loadRanks(db);
  const [people, units, posts] = await Promise.all([
    loadPeople(db, { ranks, today: today(now) }),
    loadOrgUnits(db),
    db.select({ id: post.id, name: post.name }).from(post)
  ]);
  const unassigned = units.find((u) => u.kind === "unassigned");
  const current = people.filter((p) => !p.dischargedOn);
  return units.map((u) => {
    var _a, _b;
    const members = current.filter((p) => {
      var _a2;
      return ((_a2 = p.orgUnitId) != null ? _a2 : unassigned == null ? void 0 : unassigned.id) === u.id;
    });
    const activeCount = members.filter((p) => p.status === "Aktiv").length;
    const lead = u.leadPostId ? current.filter((p) => p.postIds.includes(u.leadPostId)).sort(compareByRank).map((p) => holderView(p, ranks)) : [];
    return {
      ...orgUnitView(u),
      leadPost: u.leadPostId ? (_b = (_a = posts.find((p) => p.id === u.leadPostId)) == null ? void 0 : _a.name) != null ? _b : null : null,
      lead,
      strength: members.length,
      active: activeCount,
      share: members.length ? activeCount / members.length : 0
    };
  });
}

export { orgUnitTiles as a, orgChart as o };
//# sourceMappingURL=org-chart.mjs.map
