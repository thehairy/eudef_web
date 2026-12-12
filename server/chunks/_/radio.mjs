import { b0 as catalogRadio, b9 as slotGroup, be as slotSquad, aZ as teamSet, aU as mission, F as ServiceError, bf as isZeusGroup, bg as slotRadioRole, a_ as loadSlotList, bh as normalizeGroupRadio, bi as normalizeRadioSetting, bc as normalizeListRadio, L as auditLog } from '../nitro/nitro.mjs';
import { asc, eq } from 'drizzle-orm';

async function audit(db, actor, action, entity, entityId, data) {
  await db.insert(auditLog).values({ actorId: actor.id, action, entity, entityId: String(entityId), data });
}
async function loadRadioDevices(db) {
  const rows = await db.select().from(catalogRadio).orderBy(asc(catalogRadio.sort), asc(catalogRadio.id));
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    isDefault: r.isDefault,
    reach: r.reach,
    tuning: r.tuning,
    bandMin: r.bandMin,
    bandMax: r.bandMax,
    recMin: r.recMin,
    recMax: r.recMax,
    blocks: r.blocks,
    channels: r.channels,
    stepKhz: r.stepKhz,
    channelLabel: r.channelLabel,
    freeLabel: r.freeLabel
  }));
}
async function radioUsage(db) {
  var _a, _b, _c, _d, _e;
  const [groups, squads, sets, missions] = await Promise.all([
    db.select({ r: slotGroup.radio }).from(slotGroup),
    db.select({ r: slotSquad.radio }).from(slotSquad),
    db.select({ r: teamSet.radio }).from(teamSet),
    db.select({ r: mission.radio }).from(mission)
  ]);
  const out = /* @__PURE__ */ new Map();
  const add = (id) => {
    var _a2;
    if (id) out.set(id, ((_a2 = out.get(id)) != null ? _a2 : 0) + 1);
  };
  for (const g of groups) add((_b = (_a = g.r) == null ? void 0 : _a.sr) == null ? void 0 : _b.radioId);
  for (const q of squads) add((_c = q.r) == null ? void 0 : _c.radioId);
  for (const l of [...sets, ...missions]) for (const n of (_e = (_d = l.r) == null ? void 0 : _d.nets) != null ? _e : []) add(n.radioId);
  return out;
}
async function updateRadioDevice(db, actor, id, input) {
  const pair = (a, b, what) => {
    if (a !== null && b !== null && a > b) throw new ServiceError(`${what}: der erste Wert muss kleiner sein.`, 400);
  };
  pair(input.bandMin, input.bandMax, "Band");
  pair(input.recMin, input.recMax, "Empfohlen");
  await db.transaction(async (tx) => {
    var _a, _b;
    const [r] = await tx.select().from(catalogRadio).where(eq(catalogRadio.id, id));
    if (!r) throw new ServiceError("Funkger\xE4t nicht gefunden.", 404);
    const values = {
      reach: input.reach,
      tuning: input.tuning,
      bandMin: input.bandMin,
      bandMax: input.bandMax,
      recMin: input.recMin,
      recMax: input.recMax,
      blocks: input.blocks,
      channels: input.channels,
      stepKhz: input.stepKhz === void 0 ? r.stepKhz : input.stepKhz,
      channelLabel: input.channelLabel === void 0 ? r.channelLabel : ((_a = input.channelLabel) == null ? void 0 : _a.trim().slice(0, 16)) || null,
      freeLabel: input.freeLabel === void 0 ? r.freeLabel : ((_b = input.freeLabel) == null ? void 0 : _b.trim().slice(0, 16)) || null
    };
    const isDefault = r.isDefault && r.reach === input.reach;
    await tx.update(catalogRadio).set({ ...values, isDefault }).where(eq(catalogRadio.id, id));
    await audit(tx, actor, "catalog.radio.update", "catalog_radio", id, { name: r.name, ...values });
  });
}
function leadGroupsOf(groups, assignment, memberId) {
  const out = [];
  for (const g of groups) {
    if (isZeusGroup(g)) continue;
    if (g.slots.some((_, i) => assignment[`${g.key}:${i}`] === memberId && slotRadioRole(g, i) === "lead")) out.push(g.key);
  }
  return out;
}
async function saveMissionRadio(db, actor, missionId, edit, scope) {
  const all = scope === "all";
  if (!all && edit.nets) throw new ServiceError("Longrange-Netze \xE4ndert der Zeus.", 403);
  await db.transaction(async (tx) => {
    var _a, _b, _c;
    const groups = await loadSlotList(tx, { missionId });
    const changed = [];
    for (const [key, t] of Object.entries((_a = edit.teams) != null ? _a : {})) {
      const g = groups.find((x) => x.key === key);
      if (!(g == null ? void 0 : g.id)) throw new ServiceError(`Team \u201E${key}\u201C gibt es in dieser Mission nicht.`, 400);
      if (!all && !scope.includes(key)) throw new ServiceError(`Das Team ${g.name} darfst du nicht \xE4ndern.`, 403);
      if (!all && (t.lr !== void 0 || t.reportsTo !== void 0)) throw new ServiceError("Longrange und \u201EMeldet an\u201C \xE4ndert der Zeus.", 403);
      const cur = (_b = g.radio) != null ? _b : { sr: null, lr: null, reportsTo: "" };
      const next = normalizeGroupRadio({
        sr: t.sr === void 0 ? cur.sr : t.sr,
        lr: t.lr === void 0 ? cur.lr : t.lr,
        reportsTo: t.reportsTo === void 0 ? cur.reportsTo : t.reportsTo
      });
      await tx.update(slotGroup).set({ radio: next }).where(eq(slotGroup.id, g.id));
      for (const [qk, r] of Object.entries((_c = t.squads) != null ? _c : {})) {
        if (!g.squads.some((q) => q.key === qk)) throw new ServiceError(`Trupp \u201E${qk}\u201C gibt es in ${g.name} nicht.`, 400);
        const rows = await tx.select({ id: slotSquad.id, key: slotSquad.key }).from(slotSquad).where(eq(slotSquad.groupId, g.id));
        const row = rows.find((x) => x.key === qk);
        if (row) await tx.update(slotSquad).set({ radio: normalizeRadioSetting(r) }).where(eq(slotSquad.id, row.id));
      }
      changed.push(g.name);
    }
    if (edit.nets) {
      const list = normalizeListRadio({ nets: edit.nets });
      await tx.update(mission).set({ radio: list }).where(eq(mission.id, missionId));
      changed.push("Longrange");
    }
    await audit(tx, actor, "mission.radio", "mission", missionId, { changed });
  });
}

export { leadGroupsOf as a, loadRadioDevices as l, radioUsage as r, saveMissionRadio as s, updateRadioDevice as u };
//# sourceMappingURL=radio.mjs.map
