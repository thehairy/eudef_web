import { ph as briefing, kr as loadMissionState, pi as normalizeBriefing, pj as blocksForViewer, pk as canManageMission, pl as parseSlotKey, bO as isZeusGroup, bP as slotRadioRole } from '../nitro/nitro.mjs';
import { eq } from 'drizzle-orm';

function blockViewerOf(st, v, now = /* @__PURE__ */ new Date()) {
  var _a, _b, _c, _d;
  const all = canManageMission(st, v) || st.m.status === "ended" && v.permissions.includes("event.edit");
  const myKey = (_b = (_a = Object.entries(st.assignment).find(([, id]) => id === v.memberId)) == null ? void 0 : _a[0]) != null ? _b : null;
  const p = myKey ? parseSlotKey(myKey) : null;
  const g = p ? st.groups.find((x) => x.key === p.group) : void 0;
  const leadGroup = !!g && g.kind === "fuehrung" && !isZeusGroup(g);
  const leadSlot = !!g && !!p && ["lead", "squadLead"].includes(slotRadioRole(g, p.index));
  const signup = (_c = st.signups.get(v.memberId)) == null ? void 0 : _c.status;
  return {
    guest: false,
    all,
    participant: !!myKey || signup === "yes" || signup === "later",
    lead: leadGroup || leadSlot,
    team: (_d = g == null ? void 0 : g.key) != null ? _d : null,
    allTeams: leadGroup,
    now,
    ups: st.ups,
    startsAt: st.m.startsAt
  };
}
function guestViewer(st, now = /* @__PURE__ */ new Date()) {
  return { guest: true, all: false, participant: false, lead: false, team: null, allTeams: false, now, ups: st.ups, startsAt: st.m.startsAt };
}
const refsOf = (b) => {
  var _a;
  return [...b.d.att ? [b.d.att] : [], ...(_a = b.d.atts) != null ? _a : []];
};
function briefingForViewer(raw, w) {
  const full = normalizeBriefing(raw != null ? raw : {});
  if (!full.blocks || w.all) return { briefing: full, withheld: [], hiddenRefs: /* @__PURE__ */ new Set() };
  const { blocks, withheld } = blocksForViewer(full.blocks, w);
  const shown = new Set(blocks.flatMap(refsOf));
  const hiddenRefs = new Set(full.blocks.filter((b2) => !blocks.includes(b2)).flatMap(refsOf).filter((r) => !shown.has(r)));
  const b = normalizeBriefing({ ...raw && typeof raw === "object" ? raw : {}, blocks });
  if (withheld.includes("karte")) delete b.map;
  if (withheld.includes("lesen")) delete b.reading;
  return { briefing: b, withheld, hiddenRefs };
}
async function hiddenRefsFor(db, missionId, v) {
  var _a;
  const [brief] = await db.select({ data: briefing.data }).from(briefing).where(eq(briefing.missionId, missionId));
  if (!Array.isArray((_a = brief == null ? void 0 : brief.data) == null ? void 0 : _a.blocks)) return /* @__PURE__ */ new Set();
  const st = await loadMissionState(db, missionId);
  return st ? briefingForViewer(brief.data, blockViewerOf(st, v)).hiddenRefs : /* @__PURE__ */ new Set();
}

export { blockViewerOf as a, briefingForViewer as b, guestViewer as g, hiddenRefsFor as h };
//# sourceMappingURL=briefing-visibility.mjs.map
