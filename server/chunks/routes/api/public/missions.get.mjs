import { n as defineCachedEventHandler } from '../../../nitro/nitro.mjs';
import { m as member, T as mission, am as catalogMap, X as missionZeus, B as slotGroup, D as slot, a8 as slotAssignment, ai as catalogDlc, aa as missionDlc, u as useDb } from '../../../_/db.mjs';
import { sql, eq, and, gt, asc, inArray, or } from 'drizzle-orm';
import 'unhead/server';
import '../../../_/vue.mjs';
import 'unhead/legacy';
import 'unhead/plugins';
import 'node:http';
import 'node:https';
import 'node:events';
import 'node:buffer';
import 'node:fs';
import 'node:path';
import 'node:crypto';
import 'node:url';
import '@iconify/utils';
import 'consola';
import 'drizzle-orm/mysql2';
import 'mysql2/promise';
import 'drizzle-orm/mysql-core';

async function upcomingMissions(db, opts = {}) {
  var _a, _b;
  const now = (_a = opts.now) != null ? _a : /* @__PURE__ */ new Date();
  const rows = await db.select({
    id: mission.id,
    eventNo: mission.eventNo,
    type: mission.type,
    title: mission.title,
    startsAt: mission.startsAt,
    endsAt: mission.endsAt,
    map: sql`COALESCE(${catalogMap.name}, ${mission.mapName})`,
    builder: member.callsign
  }).from(mission).leftJoin(catalogMap, eq(catalogMap.id, mission.mapId)).leftJoin(member, eq(member.id, mission.builderId)).where(and(eq(mission.status, "published"), gt(mission.endsAt, now))).orderBy(asc(mission.startsAt)).limit((_b = opts.limit) != null ? _b : 3);
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);
  const [zeus, slots, taken, dlcs] = await Promise.all([
    db.select({ missionId: missionZeus.missionId, callsign: member.callsign, position: missionZeus.position }).from(missionZeus).innerJoin(member, eq(member.id, missionZeus.memberId)).where(inArray(missionZeus.missionId, ids)).orderBy(asc(missionZeus.position)),
    db.select({ missionId: slotGroup.missionId, n: sql`COUNT(*)` }).from(slot).innerJoin(slotGroup, eq(slotGroup.id, slot.groupId)).where(and(inArray(slotGroup.missionId, ids), or(eq(slotGroup.mode, "on"), eq(slotGroup.isOpen, true)))).groupBy(slotGroup.missionId),
    db.select({ missionId: slotAssignment.missionId, n: sql`COUNT(*)` }).from(slotAssignment).innerJoin(slot, eq(slot.id, slotAssignment.slotId)).innerJoin(slotGroup, eq(slotGroup.id, slot.groupId)).where(and(inArray(slotAssignment.missionId, ids), or(eq(slotGroup.mode, "on"), eq(slotGroup.isOpen, true)))).groupBy(slotAssignment.missionId),
    db.select({ missionId: missionDlc.missionId, name: catalogDlc.name }).from(missionDlc).innerJoin(catalogDlc, eq(catalogDlc.id, missionDlc.dlcId)).where(inArray(missionDlc.missionId, ids)).orderBy(asc(catalogDlc.sort))
  ]);
  const count = (list, id) => {
    var _a2, _b2;
    return Number((_b2 = (_a2 = list.find((r) => r.missionId === id)) == null ? void 0 : _a2.n) != null ? _b2 : 0);
  };
  return rows.map((r) => {
    var _a2, _b2, _c;
    return {
      ...r,
      map: (_a2 = r.map) != null ? _a2 : "",
      zeus: (_c = (_b2 = zeus.find((z2) => z2.missionId === r.id)) == null ? void 0 : _b2.callsign) != null ? _c : null,
      slots: { taken: count(taken, r.id), total: count(slots, r.id) },
      dlcs: dlcs.filter((d) => d.missionId === r.id).map((d) => d.name)
    };
  });
}

const missions_get = defineCachedEventHandler(async () => {
  try {
    return await upcomingMissions(useDb());
  } catch (error) {
    console.error("[public/missions]", error);
    return [];
  }
}, { maxAge: 60, name: "public-missions", swr: false });

export { missions_get as default };
//# sourceMappingURL=missions.get.mjs.map
