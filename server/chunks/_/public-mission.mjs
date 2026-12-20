import { b as briefingForViewer, g as guestViewer } from './briefing-visibility.mjs';
import { pX as parseLandingOffset, kr as loadMissionState, b2 as loadMaster, bq as catalogMap, pi as briefing, kt as memberNames, pY as slotKey, pZ as briefingVars, p_ as groupShortName, pS as eventTypeLabel, p$ as varMap, q0 as scheduleTimes, pM as normalizeSchedule, q1 as isBlockEmpty, q2 as blockTexts, q3 as blockTitle, q4 as missionImage, q5 as missionClosed, q6 as missionRunning, q7 as resolvePlaceholders } from '../nitro/nitro.mjs';
import { eq } from 'drizzle-orm';

function guestSettings(page) {
  var _a, _b;
  const b = page.blocks.find((x) => x.type === "missions");
  return {
    showNames: ((_a = b == null ? void 0 : b.f.names) != null ? _a : "an") !== "aus",
    steps: ((_b = b == null ? void 0 : b.items) != null ? _b : []).filter((it) => {
      var _a2, _b2;
      return ((_a2 = it.title) == null ? void 0 : _a2.trim()) && parseLandingOffset((_b2 = it.at) != null ? _b2 : "");
    }).map((it) => {
      var _a2;
      return { at: it.at, title: it.title.trim(), text: ((_a2 = it.text) != null ? _a2 : "").trim() };
    })
  };
}
const TIME = new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" });
const DATE = new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", weekday: "short", day: "2-digit", month: "2-digit", year: "numeric" });
async function guestMission(db, missionId, page, now = /* @__PURE__ */ new Date()) {
  var _a, _b, _c, _d, _e, _f, _g, _h, _i;
  const st = await loadMissionState(db, missionId);
  if (!st || st.m.status !== "published") return null;
  const settings = guestSettings(page);
  const master = await loadMaster(db);
  const [map] = st.m.mapId ? await db.select().from(catalogMap).where(eq(catalogMap.id, st.m.mapId)) : [];
  const [brief] = await db.select({ data: briefing.data }).from(briefing).where(eq(briefing.missionId, missionId));
  const shown = st.groups.filter((g) => g.mode === "on" || g.isOpen);
  const occupantIds = Object.values(st.assignment);
  const names = await memberNames(db, [...occupantIds, ...st.zeusIds, ...st.m.builderId ? [st.m.builderId] : []]);
  const nameOf = (id) => {
    var _a2;
    return id ? (_a2 = names.get(id)) != null ? _a2 : "" : "";
  };
  const teams = shown.map((g) => {
    const occ = g.slots.map((_, i) => {
      var _a2;
      return (_a2 = st.assignment[slotKey(g.key, i)]) != null ? _a2 : null;
    });
    const taken = g.slots.map((_, i) => occ[i] !== null || st.guests[slotKey(g.key, i)] !== void 0);
    return {
      key: g.key,
      name: g.name,
      filled: taken.filter(Boolean).length,
      total: g.slots.length,
      roles: [...new Set(g.slots.map((x) => master.roleName(x.roleId)))],
      slots: taken,
      names: settings.showNames ? occ.filter((x) => x !== null).map(nameOf).filter(Boolean) : []
    };
  });
  const assigned = new Set(occupantIds);
  const yes = new Set([...st.signups.entries()].filter(([, x]) => x.status === "yes").map(([id]) => id));
  for (const id of assigned) yes.add(id);
  const { briefing: b } = briefingForViewer((_a = brief == null ? void 0 : brief.data) != null ? _a : {}, guestViewer(st, now));
  const leads = {};
  if (settings.showNames) {
    for (const g of st.groups) {
      const i = g.slots.findIndex((x) => master.roleMatch(x.roleId, /fhr|führ/i));
      leads[g.key] = i >= 0 ? nameOf(st.assignment[slotKey(g.key, i)]) : "";
    }
  }
  const vars = briefingVars({
    title: st.m.title,
    typeLabel: eventTypeLabel(st.m.type),
    map: (_b = map == null ? void 0 : map.name) != null ? _b : st.m.mapName,
    date: DATE.format(st.m.startsAt),
    start: TIME.format(st.m.startsAt),
    end: TIME.format(st.m.endsAt),
    up1: "",
    up2: "",
    loadout: "",
    dlcs: st.dlcIds.map((id) => {
      var _a2;
      return (_a2 = master.dlcs.get(id)) != null ? _a2 : "DLC";
    }),
    zeus: settings.showNames ? st.zeusIds.map(nameOf) : [],
    builder: settings.showNames ? nameOf(st.m.builderId) : "",
    platoonLead: (_d = (_c = Object.entries(leads).find(([k]) => {
      var _a2;
      return ((_a2 = st.groups.find((g) => g.key === k)) == null ? void 0 : _a2.kind) === "fuehrung" && k !== "zeus";
    })) == null ? void 0 : _c[1]) != null ? _d : "",
    leads,
    ownForces: shown.map((g) => groupShortName(g.name)).join(", "),
    yesCount: yes.size,
    groups: st.groups,
    briefing: { ...b, nets: {} }
  }).filter((gr) => gr.title !== "Funk");
  const vm = varMap(vars).values;
  const text = (v) => resolvePlaceholders(v != null ? v : "", vm).trim();
  const steps = scheduleTimes((_e = normalizeSchedule(st.m.schedule)) != null ? _e : settings.steps, st.m.startsAt, st.m.endsAt);
  return {
    id: st.m.id,
    eventNo: st.m.eventNo,
    type: st.m.type,
    typeLabel: eventTypeLabel(st.m.type),
    title: st.m.title,
    startsAt: st.m.startsAt,
    endsAt: st.m.endsAt,
    running: missionRunning(st.m, now),
    over: missionClosed(st.m, now),
    map: { name: (_f = map == null ? void 0 : map.name) != null ? _f : st.m.mapName, biome: (_g = map == null ? void 0 : map.biome) != null ? _g : "", image: missionImage(st.m.id, st.m.coverUploadId, map == null ? void 0 : map.image) },
    dlcs: st.dlcIds.map((id) => {
      var _a2;
      return (_a2 = master.dlcs.get(id)) != null ? _a2 : "DLC";
    }),
    showNames: settings.showNames,
    zeus: settings.showNames ? nameOf(st.zeusIds[0]) || null : null,
    builder: settings.showNames ? nameOf(st.m.builderId) || null : null,
    slots: { taken: teams.reduce((n, t) => n + t.filled, 0), total: teams.reduce((n, t) => n + t.total, 0) },
    yesCount: yes.size,
    teams,
    steps,
    briefing: {
      lage: text(b.feind),
      auftrag: text(b.auftrag),
      absicht: text(b.absicht),
      /** Weitere freigegebene Bausteine als Überschrift + Text (Baukasten, WUN-62) */
      more: ((_h = b.blocks) != null ? _h : []).filter((x) => x.on && !["feind", "auftrag", "absicht", "abschnitt", "trenner"].includes(x.t) && !isBlockEmpty(x)).map((x) => ({ key: x.id, label: blockTitle(x), text: text(blockTexts([{ ...x, d: { ...x.d, title: "", label: "" } }]).join("\n")) })).filter((x) => x.text)
    },
    /** Vorschaubild der Lagekarte, nur wenn der Zeus es für Gäste freigegeben hat */
    mapPreview: ((_i = b.map) == null ? void 0 : _i.guest) ? `/api/public/missions/${st.m.id}/map-preview` : null
  };
}

export { guestMission as a, guestSettings as g };
//# sourceMappingURL=public-mission.mjs.map
