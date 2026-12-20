import { bq as catalogMap, br as catalogLoadout, bs as catalogDlc, bt as mission, bu as missionDlc, bv as slotDlc, bw as BIOMES, b2 as loadMaster, bx as teamSet, by as loadSlotList, bz as loadPresets, am as member, bA as catalogRadio, F as ServiceError, bB as guessBiome, bC as acreRadioDefaults, bD as deleteUploads, bE as sniffImage, bF as storeUpload, b7 as role, bG as slotLimit, bH as slotLimitRole, bI as slotGroup, bJ as sanitizeGroups, bK as savePreset, bL as normalizeListRadio, bM as saveSlotList, L as auditLog } from '../nitro/nitro.mjs';
import { l as loadRadioDevices, r as radioUsage } from './radio.mjs';
import { asc, count, isNull, eq, and, ne } from 'drizzle-orm';

async function audit(db, actor, action, entity, entityId, data = {}) {
  await db.insert(auditLog).values({ actorId: actor.id, action, entity, entityId: entityId === null ? null : String(entityId), data });
}
async function templateData(db, ownerMemberId) {
  const master = await loadMaster(db);
  const sets = await db.select().from(teamSet).where(ownerMemberId === null ? isNull(teamSet.ownerMemberId) : eq(teamSet.ownerMemberId, ownerMemberId)).orderBy(asc(teamSet.sort), asc(teamSet.id));
  const teamSets = await Promise.all(sets.map(async (t) => {
    var _a;
    return { id: t.id, name: t.name, isStandard: t.isStandard, disabled: t.disabled, radio: (_a = t.radio) != null ? _a : null, groups: await loadSlotList(db, { teamSetId: t.id }) };
  }));
  const presets = await loadPresets(db, ownerMemberId);
  const members = await db.select({ id: member.id, callsign: member.callsign }).from(member).where(and(eq(member.kind, "person"), isNull(member.dischargedOn))).orderBy(asc(member.callsign));
  const standard = ownerMemberId === null ? null : await (async () => {
    var _a;
    const [t] = await db.select().from(teamSet).where(and(isNull(teamSet.ownerMemberId), eq(teamSet.isStandard, true)));
    return t ? { id: t.id, name: t.name, radio: (_a = t.radio) != null ? _a : null, groups: await loadSlotList(db, { teamSetId: t.id }) } : null;
  })();
  const presetIds = presets.map((p) => p.id).filter(Boolean);
  const sharedPresets = ownerMemberId === null ? [] : await loadPresets(db, null);
  return {
    teamSets,
    presets,
    sharedPresets,
    standard,
    limits: master.limits,
    roles: master.roleList,
    areas: master.areas.map((a) => ({ id: a.id, code: a.code, name: a.name, color: a.color })),
    dlcs: [...master.dlcs].map(([id, name]) => ({ id, name })),
    members,
    presetIds,
    radios: await loadRadioDevices(db)
  };
}
async function ownedSet(tx, id, ownerMemberId) {
  var _a;
  const [t] = await tx.select().from(teamSet).where(eq(teamSet.id, id));
  if (!t || ((_a = t.ownerMemberId) != null ? _a : null) !== ownerMemberId) throw new ServiceError("Vorlage nicht gefunden.", 404);
  return t;
}
async function saveTeamSet(db, actor, ownerMemberId, input) {
  const name = input.name.trim().slice(0, 128);
  if (!name) throw new ServiceError("Bitte einen Namen angeben.", 400);
  return db.transaction(async (tx) => {
    var _a, _b, _c;
    const master = await loadMaster(tx);
    const groups = sanitizeGroups(input.groups, master);
    let id = (_a = input.id) != null ? _a : null;
    const radio = input.radio === void 0 ? {} : { radio: input.radio ? normalizeListRadio(input.radio) : null };
    if (id) {
      await ownedSet(tx, id, ownerMemberId);
      await tx.update(teamSet).set({ name, ...radio }).where(eq(teamSet.id, id));
    } else {
      const n = (_c = (_b = (await tx.select({ n: count() }).from(teamSet))[0]) == null ? void 0 : _b.n) != null ? _c : 0;
      id = (await tx.insert(teamSet).values({ name, ownerMemberId, isStandard: false, sort: Number(n), ...radio }))[0].insertId;
    }
    await saveSlotList(tx, { teamSetId: id }, groups);
    await audit(tx, actor, ownerMemberId ? "slots.own.save" : "slots.teamset.save", "team_set", id, { name, groups: groups.length });
    return { id };
  });
}
async function deleteTeamSet(db, actor, ownerMemberId, id) {
  return db.transaction(async (tx) => {
    const t = await ownedSet(tx, id, ownerMemberId);
    if (t.isStandard) throw new ServiceError("Die Standard-Vorlage l\xE4sst sich nicht l\xF6schen. Mach erst eine andere zum Standard.", 409);
    if (ownerMemberId === null) {
      const [std] = await tx.select({ id: teamSet.id }).from(teamSet).where(and(isNull(teamSet.ownerMemberId), eq(teamSet.isStandard, true)));
      if (std) await tx.update(mission).set({ sourceTeamSetId: std.id }).where(eq(mission.sourceTeamSetId, id));
    }
    await tx.delete(teamSet).where(eq(teamSet.id, id));
    await audit(tx, actor, ownerMemberId ? "slots.own.delete" : "slots.teamset.delete", "team_set", id, { name: t.name });
  });
}
async function setStandardTeamSet(db, actor, id) {
  return db.transaction(async (tx) => {
    const t = await ownedSet(tx, id, null);
    await tx.update(teamSet).set({ isStandard: false }).where(and(isNull(teamSet.ownerMemberId), ne(teamSet.id, id)));
    await tx.update(teamSet).set({ isStandard: true, disabled: false }).where(eq(teamSet.id, id));
    await audit(tx, actor, "slots.teamset.standard", "team_set", id, { name: t.name });
  });
}
async function setTeamSetDisabled(db, actor, ownerMemberId, id, disabled) {
  return db.transaction(async (tx) => {
    const t = await ownedSet(tx, id, ownerMemberId);
    if (disabled && t.isStandard) throw new ServiceError("Die vorgeschlagene Vorlage l\xE4sst sich nicht deaktivieren. Mach erst eine andere zum Vorschlag.", 409);
    if (t.disabled === disabled) return;
    await tx.update(teamSet).set({ disabled }).where(eq(teamSet.id, id));
    await audit(tx, actor, `${ownerMemberId ? "slots.own" : "slots.teamset"}.${disabled ? "disable" : "enable"}`, "team_set", id, { name: t.name });
  });
}
async function savePresetGroup(db, actor, ownerMemberId, group) {
  return db.transaction(async (tx) => {
    const master = await loadMaster(tx);
    const [g] = sanitizeGroups([group], master);
    const id = await savePreset(tx, ownerMemberId, g);
    await audit(tx, actor, ownerMemberId ? "slots.own.preset" : "slots.preset.save", "slot_group", id, { name: g.name });
    return { id };
  });
}
async function deletePreset(db, actor, ownerMemberId, id) {
  const [g] = await db.select().from(slotGroup).where(and(
    eq(slotGroup.id, id),
    isNull(slotGroup.teamSetId),
    isNull(slotGroup.missionId),
    ownerMemberId === null ? isNull(slotGroup.ownerMemberId) : eq(slotGroup.ownerMemberId, ownerMemberId)
  ));
  if (!g) throw new ServiceError("Preset nicht gefunden.", 404);
  await db.delete(slotGroup).where(eq(slotGroup.id, id));
  await audit(db, actor, ownerMemberId ? "slots.own.preset.delete" : "slots.preset.delete", "slot_group", id, { name: g.name });
}
async function setPresetDisabled(db, actor, ownerMemberId, id, disabled) {
  const [g] = await db.select().from(slotGroup).where(and(
    eq(slotGroup.id, id),
    isNull(slotGroup.teamSetId),
    isNull(slotGroup.missionId),
    ownerMemberId === null ? isNull(slotGroup.ownerMemberId) : eq(slotGroup.ownerMemberId, ownerMemberId)
  ));
  if (!g) throw new ServiceError("Preset nicht gefunden.", 404);
  if (g.disabled === disabled) return;
  await db.update(slotGroup).set({ disabled }).where(eq(slotGroup.id, id));
  await audit(db, actor, `${ownerMemberId ? "slots.own.preset" : "slots.preset"}.${disabled ? "disable" : "enable"}`, "slot_group", id, { name: g.name });
}
async function saveLimits(db, actor, limits) {
  return db.transaction(async (tx) => {
    const roles = new Set((await tx.select({ id: role.id }).from(role)).map((r) => r.id));
    for (const l of limits) {
      if (!l.roleIds.length) throw new ServiceError("Jede Begrenzung braucht mindestens eine Rolle.", 400);
      if (l.min === null && l.max === null) throw new ServiceError("Jede Begrenzung braucht ein Minimum oder Maximum.", 400);
      if (l.min !== null && l.max !== null && l.min > l.max) throw new ServiceError("Minimum gr\xF6\xDFer als Maximum.", 400);
      if (l.roleIds.some((r) => !roles.has(r))) throw new ServiceError("Unbekannte Rolle in einer Begrenzung.", 400);
    }
    await tx.delete(slotLimit);
    for (const [i, l] of limits.entries()) {
      const id = (await tx.insert(slotLimit).values({ scope: l.scope, perRole: l.perRole, min: l.min, max: l.max, note: l.note.slice(0, 255), sort: i }))[0].insertId;
      await tx.insert(slotLimitRole).values([...new Set(l.roleIds)].map((roleId) => ({ limitId: id, roleId })));
    }
    await audit(tx, actor, "limits.save", "slot_limit", null, { count: limits.length });
  });
}
const byName = new Intl.Collator("de", { numeric: true, sensitivity: "base" });
const sortByName = (list) => [...list].sort((a, b) => byName.compare(a.name, b.name));
const MAP_IMAGE_MAX_BYTES = 3 * 1024 * 1024;
async function catalogData(db) {
  const [maps, loadouts, dlcs, radios, radioUse, mapUse, loadoutUse, dlcUse, slotDlcUse] = await Promise.all([
    db.select().from(catalogMap).orderBy(asc(catalogMap.sort), asc(catalogMap.name)),
    db.select().from(catalogLoadout).orderBy(asc(catalogLoadout.sort)),
    db.select().from(catalogDlc).orderBy(asc(catalogDlc.sort)),
    loadRadioDevices(db),
    radioUsage(db),
    db.select({ id: mission.mapId, n: count() }).from(mission).groupBy(mission.mapId),
    db.select({ id: mission.loadoutId, n: count() }).from(mission).groupBy(mission.loadoutId),
    db.select({ id: missionDlc.dlcId, n: count() }).from(missionDlc).groupBy(missionDlc.dlcId),
    db.select({ id: slotDlc.dlcId, n: count() }).from(slotDlc).groupBy(slotDlc.dlcId)
  ]);
  const used = (list, id) => {
    var _a, _b;
    return Number((_b = (_a = list.find((x) => x.id === id)) == null ? void 0 : _a.n) != null ? _b : 0);
  };
  return {
    maps: sortByName(maps).map((m) => ({ id: m.id, name: m.name, biome: m.biome, image: m.image, used: used(mapUse, m.id) })),
    // Loadouts und DLCs alphabetisch wie Karten: stabile Reihenfolge für die Seiten im Katalog
    loadouts: sortByName(loadouts).map((l) => ({ id: l.id, name: l.name, used: used(loadoutUse, l.id) })),
    dlcs: sortByName(dlcs).map((d) => ({ id: d.id, name: d.name, used: used(dlcUse, d.id) + used(slotDlcUse, d.id) })),
    radios: radios.map((r) => {
      var _a;
      return { ...r, used: (_a = radioUse.get(r.id)) != null ? _a : 0 };
    }),
    biomes: BIOMES
  };
}
const TABLE = { map: catalogMap, loadout: catalogLoadout, dlc: catalogDlc, radio: catalogRadio };
async function addCatalogEntry(db, actor, kind, name, biome) {
  var _a, _b;
  const nm = name.trim().slice(0, kind === "loadout" ? 128 : 64);
  if (!nm) throw new ServiceError("Bitte einen Namen angeben.", 400);
  const t = TABLE[kind];
  const [dupe] = await db.select({ id: t.id }).from(t).where(eq(t.name, nm));
  if (dupe) throw new ServiceError(`\u201E${nm}\u201C gibt es schon.`, 409);
  const n = (_b = (_a = (await db.select({ n: count() }).from(t))[0]) == null ? void 0 : _a.n) != null ? _b : 0;
  let id;
  if (kind === "map") {
    const b = biome && BIOMES.some((x) => x.key === biome) ? biome : guessBiome(nm);
    id = (await db.insert(catalogMap).values({ name: nm, biome: b, sort: Number(n) }))[0].insertId;
  } else if (kind === "radio") {
    id = (await db.insert(catalogRadio).values({ name: nm, sort: Number(n), ...acreRadioDefaults(nm) }))[0].insertId;
  } else {
    id = (await db.insert(t).values({ name: nm, sort: Number(n) }))[0].insertId;
  }
  await audit(db, actor, `catalog.${kind}.add`, `catalog_${kind}`, id, { name: nm });
  return { id };
}
async function renameCatalogEntry(db, actor, kind, id, name) {
  const nm = name.trim().slice(0, kind === "loadout" ? 128 : 64);
  if (!nm) throw new ServiceError("Bitte einen Namen angeben.", 400);
  const t = TABLE[kind];
  const [cur] = await db.select({ id: t.id, name: t.name }).from(t).where(eq(t.id, id));
  if (!cur) throw new ServiceError("Eintrag nicht gefunden.", 404);
  if (cur.name === nm) return;
  const [dupe] = await db.select({ id: t.id }).from(t).where(and(eq(t.name, nm), ne(t.id, id)));
  if (dupe) throw new ServiceError(`\u201E${nm}\u201C gibt es schon.`, 409);
  await db.update(t).set({ name: nm }).where(eq(t.id, id));
  await audit(db, actor, `catalog.${kind}.rename`, `catalog_${kind}`, id, { from: cur.name, to: nm });
}
async function setMapImage(db, actor, id, base64) {
  const buf = Buffer.from(base64, "base64");
  if (!buf.length) throw new ServiceError("Bitte ein Bild w\xE4hlen.", 400);
  if (buf.length > MAP_IMAGE_MAX_BYTES) throw new ServiceError("Das Bild ist gr\xF6\xDFer als 3 MB.", 400);
  const mime = sniffImage(buf);
  if (!mime) throw new ServiceError("Bitte ein Bild w\xE4hlen (PNG, JPG oder WebP).", 400);
  const [m] = await db.select({ id: catalogMap.id, old: catalogMap.imageUploadId }).from(catalogMap).where(eq(catalogMap.id, id));
  if (!m) throw new ServiceError("Karte nicht gefunden.", 404);
  const uploadId = await storeUpload(db, { kind: "map_image", mime, data: buf, uploadedById: actor.id });
  await db.update(catalogMap).set({ image: `/api/maps/${id}/image?v=${Date.now().toString(36)}`, imageUploadId: uploadId }).where(eq(catalogMap.id, id));
  await deleteUploads(db, [m.old]);
  await audit(db, actor, "catalog.map.image", "catalog_map", id, { mime, bytes: buf.length });
}
async function removeMapImage(db, actor, id) {
  const [m] = await db.select({ old: catalogMap.imageUploadId }).from(catalogMap).where(eq(catalogMap.id, id));
  const res = await db.update(catalogMap).set({ image: null, imageUploadId: null }).where(eq(catalogMap.id, id));
  if (!res[0].affectedRows) throw new ServiceError("Karte nicht gefunden.", 404);
  await deleteUploads(db, [m == null ? void 0 : m.old]);
  await audit(db, actor, "catalog.map.image.remove", "catalog_map", id, {});
}
async function updateMapBiome(db, actor, id, biome) {
  if (!BIOMES.some((x) => x.key === biome)) throw new ServiceError("Unbekanntes Gel\xE4nde.", 400);
  const res = await db.update(catalogMap).set({ biome }).where(eq(catalogMap.id, id));
  if (!res[0].affectedRows) throw new ServiceError("Karte nicht gefunden.", 404);
  await audit(db, actor, "catalog.map.biome", "catalog_map", id, { biome });
}
async function setDefaultRadio(db, actor, id) {
  await db.transaction(async (tx) => {
    const [r] = await tx.select().from(catalogRadio).where(eq(catalogRadio.id, id));
    if (!r) throw new ServiceError("Funkger\xE4t nicht gefunden.", 404);
    await tx.update(catalogRadio).set({ isDefault: false }).where(eq(catalogRadio.reach, r.reach));
    await tx.update(catalogRadio).set({ isDefault: true }).where(eq(catalogRadio.id, id));
    await audit(tx, actor, "catalog.radio.default", "catalog_radio", id, { name: r.name });
  });
}
async function removeCatalogEntry(db, actor, kind, id) {
  const data = await catalogData(db);
  const list = { map: data.maps, loadout: data.loadouts, dlc: data.dlcs, radio: data.radios }[kind];
  const e = list.find((x) => x.id === id);
  if (!e) throw new ServiceError("Eintrag nicht gefunden.", 404);
  if (e.used) throw new ServiceError(kind === "radio" ? `\u201E${e.name}\u201C ist ${e.used}\xD7 im Funk von Vorlagen oder Missionen eingetragen und l\xE4sst sich nicht entfernen.` : `\u201E${e.name}\u201C wird in ${e.used} Mission${e.used === 1 ? "" : "en"} bzw. Slots genutzt und l\xE4sst sich nicht entfernen.`, 409);
  if (kind === "radio" && e.isDefault) throw new ServiceError("Das Standard-Funkger\xE4t l\xE4sst sich nicht entfernen.", 409);
  const t = TABLE[kind];
  await db.delete(t).where(eq(t.id, id));
  await audit(db, actor, `catalog.${kind}.remove`, `catalog_${kind}`, id, { name: e.name });
}

export { renameCatalogEntry as a, addCatalogEntry as b, catalogData as c, removeMapImage as d, setMapImage as e, sortByName as f, saveLimits as g, setPresetDisabled as h, setTeamSetDisabled as i, deletePreset as j, savePresetGroup as k, setStandardTeamSet as l, deleteTeamSet as m, saveTeamSet as n, removeCatalogEntry as r, setDefaultRadio as s, templateData as t, updateMapBiome as u };
//# sourceMappingURL=mission-admin.mjs.map
