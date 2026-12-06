import { s as sanitizeGroups } from './mission-actions.mjs';
import { l as loadMaster, B as loadSlotList, C as loadPresets, at as aarBlock, au as pendingState, av as approvalIssues, aw as approvalContext, ax as nextEventNo, E as saveSlotList, ay as missionRequiredErrors, az as missionDates } from './aar.mjs';
import { S as ServiceError } from './member-admin.mjs';
import { l as sortByName } from './mission-admin.mjs';
import { am as catalogMap, aC as catalogLoadout, aD as catalogRadio, aE as teamSet, m as member, T as mission, X as missionZeus, ax as missionLog, a8 as slotAssignment, aj as missionRejection, O as operation, ac as missionApproval, ay as briefing, aa as missionDlc, ai as catalogDlc, a4 as missionTraining, a9 as missionUptier, ab as signup } from './db.mjs';
import { asc, or, eq, isNull, and, max, inArray } from 'drizzle-orm';
import { n as normalizeBriefing } from './briefing.mjs';

async function wizardData(db, v) {
  const master = await loadMaster(db);
  const ownSlots = v.permissions.includes("slots.own");
  const [maps, loadouts, radios, sets, members] = await Promise.all([
    db.select().from(catalogMap).orderBy(asc(catalogMap.sort)),
    db.select().from(catalogLoadout).orderBy(asc(catalogLoadout.sort)),
    db.select().from(catalogRadio).orderBy(asc(catalogRadio.sort)),
    db.select().from(teamSet).where(ownSlots ? or(eq(teamSet.ownerMemberId, v.id), isNull(teamSet.ownerMemberId)) : isNull(teamSet.ownerMemberId)).orderBy(asc(teamSet.sort)),
    db.select({ id: member.id, callsign: member.callsign }).from(member).where(and(eq(member.kind, "person"), isNull(member.dischargedOn))).orderBy(asc(member.callsign))
  ]);
  const teamSets = await Promise.all(sets.map(async (t) => ({ id: t.id, name: t.name, isStandard: t.isStandard, own: t.ownerMemberId !== null, groups: await loadSlotList(db, { teamSetId: t.id }) })));
  const presets = await loadPresets(db, null);
  const ownPresets = ownSlots ? await loadPresets(db, v.id) : [];
  return {
    maps: sortByName(maps).map((m) => ({ id: m.id, name: m.name, biome: m.biome, image: m.image })),
    loadouts: loadouts.map((l) => ({ id: l.id, name: l.name })),
    dlcs: [...master.dlcs].map(([id, name]) => ({ id, name })),
    radios: radios.map((r) => ({ id: r.id, name: r.name, isDefault: r.isDefault })),
    roles: master.roleList,
    areas: master.areas.map((a) => ({ id: a.id, code: a.code, name: a.name, color: a.color })),
    limits: master.limits,
    teamSets,
    presets: presets.map((p) => ({ ...p, own: false })).concat(ownPresets.map((p) => ({ ...p, own: true }))),
    members,
    /** „Eigene Team-Vorlagen“: Gruppe/Trupp als eigene Vorlage speichern */
    canOwn: ownSlots,
    /** Überfälliger eigener AAR sperrt das Erstellen (AA-03, MI-06) */
    aarBlock: await aarBlock(db, v.id)
  };
}
function dates(i) {
  const errors = missionRequiredErrors({ title: i.title, map: i.mapId ? "x" : i.mapName, date: i.date, end: i.end });
  if (!/^\d{1,2}:\d{2}$/.test(i.start)) errors.push("Beginn fehlt.");
  if (errors.length) throw new ServiceError(errors.join(" "), 400);
  const d = missionDates({ date: i.date, start: i.start, end: i.end, up1: i.up1 || null, up2: i.up2 || null });
  if (!d) throw new ServiceError("Datum oder Uhrzeit ung\xFCltig.", 400);
  if (d.up2 < d.up1) throw new ServiceError("Der 2nd UP muss nach dem 1st UP liegen.", 400);
  const opens = i.signupOpensAt ? new Date(i.signupOpensAt) : null;
  if (opens && Number.isNaN(opens.getTime())) throw new ServiceError("\u201EAnmeldung \xF6ffnet\u201C ist ung\xFCltig.", 400);
  return { ...d, opens };
}
async function validRefs(tx, i) {
  var _a, _b;
  if (!i.zeusIds.length) throw new ServiceError("Bitte einen Hauptzeus w\xE4hlen.", 400);
  const ids = [.../* @__PURE__ */ new Set([...i.zeusIds, ...i.builderId ? [i.builderId] : [], ...((_a = i.training) == null ? void 0 : _a.trainerId) ? [i.training.trainerId] : []])];
  const found = await tx.select({ id: member.id }).from(member).where(inArray(member.id, ids));
  if (found.length !== ids.length) throw new ServiceError("Unbekanntes Mitglied bei Zeus oder Missionsbauer.", 400);
  if (i.type === "training" && !((_b = i.training) == null ? void 0 : _b.areaId)) throw new ServiceError("Ausbildung: Bitte einen Bereich w\xE4hlen.", 400);
}
async function writeDetails(tx, missionId, i) {
  await tx.delete(missionZeus).where(eq(missionZeus.missionId, missionId));
  const zeus = [...new Set(i.zeusIds)];
  await tx.insert(missionZeus).values(zeus.map((memberId, n) => ({ missionId, memberId, position: n + 1 })));
  await tx.delete(missionDlc).where(eq(missionDlc.missionId, missionId));
  const dlcs = [...new Set(i.dlcIds)];
  if (dlcs.length) {
    const known = await tx.select({ id: catalogDlc.id }).from(catalogDlc).where(inArray(catalogDlc.id, dlcs));
    if (known.length) await tx.insert(missionDlc).values(known.map((d) => ({ missionId, dlcId: d.id })));
  }
  await tx.delete(missionTraining).where(eq(missionTraining.missionId, missionId));
  if (i.type === "training" && i.training) {
    await tx.insert(missionTraining).values({ missionId, areaId: i.training.areaId, trainerId: i.training.trainerId, contents: i.training.contents.map((x) => x.trim()).filter(Boolean).slice(0, 50) });
  }
}
async function writeUps(tx, missionId, up1, up2) {
  await tx.delete(missionUptier).where(eq(missionUptier.missionId, missionId));
  await tx.insert(missionUptier).values([{ missionId, stage: 1, at: up1 }, { missionId, stage: 2, at: up2 }]);
}
async function createMission(db, v, input, now = /* @__PURE__ */ new Date()) {
  if (!v.permissions.includes("mission.create")) throw new ServiceError("Keine Berechtigung, Missionen zu erstellen.", 403);
  if (input.limitsOverridden && !v.permissions.includes("mission.manage")) throw new ServiceError("\u201ESlotlimits \xFCberschreiben\u201C darf nur \u201EAlle Missionen verwalten\u201C.", 403);
  const block = await aarBlock(db, v.id, now);
  if (block) throw new ServiceError(`Dein AAR zu \u201E${block.title}\u201C ist \xFCberf\xE4llig. Erst den AAR ver\xF6ffentlichen, dann eine neue Mission anlegen.`, 409);
  const d = dates(input);
  for (let attempt = 1; ; attempt++) {
    try {
      return await createOnce();
    } catch (e) {
      if (attempt >= 3 || !isEventNoClash(e)) throw e;
    }
  }
  function createOnce() {
    return db.transaction(async (tx) => {
      var _a, _b;
      await validRefs(tx, input);
      const master = await loadMaster(tx);
      const groups = sanitizeGroups(input.useFixedHolders !== false ? input.groups : withoutFixedHolders(input.groups), master);
      if (!groups.some((g) => g.slots.length)) throw new ServiceError("Die Slotliste ist leer.", 400);
      const ref = input.teamSetId ? await loadSlotList(tx, { teamSetId: input.teamSetId }) : null;
      const ps = pendingState(approvalIssues(groups, input.limitsOverridden, ref, approvalContext(master)), null);
      const status = ps.pending ? "pending_approval" : "published";
      const values = {
        type: input.type,
        status,
        title: input.title.trim().slice(0, 255),
        startsAt: d.startsAt,
        endsAt: d.endsAt,
        mapId: input.mapId,
        mapName: input.mapId ? "" : input.mapName.trim().slice(0, 128),
        loadoutId: input.loadoutId,
        builderId: input.builderId,
        signupOpensAt: d.opens,
        publishedAt: status === "published" ? now : null,
        limitsOverridden: input.limitsOverridden,
        sourceTeamSetId: input.teamSetId,
        changedById: v.id
      };
      let id;
      if (input.missionId) {
        const [m] = await tx.select().from(mission).where(eq(mission.id, input.missionId)).for("update");
        if (!m) throw new ServiceError("Mission nicht gefunden.", 404);
        if (m.status !== "rejected" && m.status !== "draft") throw new ServiceError("Nur abgelehnte Missionen lassen sich erneut einreichen.", 409);
        if (m.createdById !== v.id && !v.permissions.includes("mission.manage")) throw new ServiceError("Nur der Ersteller kann die Mission erneut einreichen.", 403);
        id = m.id;
        await tx.update(mission).set(values).where(eq(mission.id, id));
        await tx.delete(slotAssignment).where(eq(slotAssignment.missionId, id));
        await tx.update(missionRejection).set({ seenAt: now }).where(eq(missionRejection.missionId, id));
      } else {
        const [a] = await tx.select({ n: max(mission.eventNo) }).from(mission);
        const [b] = await tx.select({ n: max(operation.eventNo) }).from(operation);
        const eventNo = nextEventNo([(_a = a == null ? void 0 : a.n) != null ? _a : null, (_b = b == null ? void 0 : b.n) != null ? _b : null]);
        id = (await tx.insert(mission).values({ ...values, eventNo, createdById: v.id }))[0].insertId;
      }
      await writeDetails(tx, id, input);
      await writeUps(tx, id, d.up1, d.up2);
      await saveSlotList(tx, { missionId: id }, groups);
      if (!ps.pending) {
        await tx.insert(missionApproval).values({ missionId: id, snapshot: groups, approvedKeys: [], approvedById: null, approvedAt: null }).onDuplicateKeyUpdate({ set: { snapshot: groups, approvedKeys: [] } });
      } else {
        await tx.delete(missionApproval).where(eq(missionApproval.missionId, id));
      }
      if (input.briefing !== void 0) {
        const b = normalizeBriefing(input.briefing);
        await tx.insert(briefing).values({ missionId: id, data: b, updatedById: v.id }).onDuplicateKeyUpdate({ set: { data: b, updatedById: v.id } });
      }
      const taken = /* @__PURE__ */ new Set();
      const place = async (slotId, memberId) => {
        if (taken.has(memberId)) return;
        taken.add(memberId);
        await tx.insert(slotAssignment).values({ missionId: id, slotId, memberId, assignedAt: now, assignedById: v.id, zeusConfirmedAt: now, zeusConfirmedById: v.id });
        await tx.insert(signup).values({ missionId: id, memberId, status: "yes", comment: "" }).onDuplicateKeyUpdate({ set: { status: "yes" } });
      };
      const saved = await loadSlotList(tx, { missionId: id });
      const hz = saved.flatMap((g) => g.slots).find((x) => master.roleMatch(x.roleId, /hauptzeus/i) && !x.fixedMemberId);
      if (hz == null ? void 0 : hz.id) await place(hz.id, input.zeusIds[0]);
      for (const g of saved) for (const x of g.slots) if (x.fixedMemberId && x.id) await place(x.id, x.fixedMemberId);
      await tx.insert(missionLog).values({
        missionId: id,
        kind: ps.pending ? "details" : "published",
        text: ps.pending ? `${v.callsign} hat die Mission eingereicht \u2013 wartet auf Genehmigung.` : `${v.callsign} hat die Mission ver\xF6ffentlicht.`,
        items: ps.pending ? ps.fresh.map((x) => x.text) : null,
        actorId: v.id,
        at: now
      });
      return { id, pending: ps.pending };
    });
  }
}
function withoutFixedHolders(groups) {
  return groups.map((g) => ({ ...g, slots: g.slots.map((x) => ({ ...x, fixedMemberId: null })) }));
}
function isEventNoClash(e) {
  var _a;
  for (let c = e; c; c = c.cause) {
    const err = c;
    if (err.code === "ER_DUP_ENTRY" && /eventNo/i.test((_a = err.message) != null ? _a : "")) return true;
  }
  return false;
}
async function updateDetails(db, v, missionId, input, now = /* @__PURE__ */ new Date()) {
  const d = dates(input);
  return db.transaction(async (tx) => {
    const [m] = await tx.select().from(mission).where(eq(mission.id, missionId)).for("update");
    if (!m) throw new ServiceError("Mission nicht gefunden.", 404);
    const zeus = (await tx.select().from(missionZeus).where(eq(missionZeus.missionId, missionId))).map((z2) => z2.memberId);
    const may = v.permissions.includes("mission.manage") || zeus.includes(v.id) || m.builderId === v.id || m.status === "ended" && v.permissions.includes("event.edit");
    if (!may) throw new ServiceError("Event-Details bearbeiten d\xFCrfen Zeus, Missionsbauer und \u201EAlle Missionen verwalten\u201C.", 403);
    const stored = (await tx.select().from(missionZeus).where(eq(missionZeus.missionId, missionId)).orderBy(asc(missionZeus.position))).map((z2) => z2.memberId);
    input = { ...input, zeusIds: stored.length ? stored : input.zeusIds, builderId: m.builderId };
    await validRefs(tx, input);
    await tx.update(mission).set({
      type: input.type,
      title: input.title.trim().slice(0, 255),
      startsAt: d.startsAt,
      endsAt: d.endsAt,
      mapId: input.mapId,
      mapName: input.mapId ? "" : input.mapName.trim().slice(0, 128),
      loadoutId: input.loadoutId,
      builderId: input.builderId,
      signupOpensAt: d.opens
    }).where(eq(mission.id, missionId));
    await writeDetails(tx, missionId, input);
    await writeUps(tx, missionId, d.up1, d.up2);
    await tx.insert(missionLog).values({ missionId, kind: "details", text: `${v.callsign} hat die Event-Details ge\xE4ndert.`, actorId: v.id, at: now });
  });
}
async function discardMission(db, v, missionId) {
  const [m] = await db.select().from(mission).where(eq(mission.id, missionId));
  if (!m) throw new ServiceError("Mission nicht gefunden.", 404);
  if (m.status !== "rejected" && m.status !== "draft") throw new ServiceError("Nur abgelehnte Missionen lassen sich verwerfen.", 409);
  if (m.createdById !== v.id && !v.permissions.includes("mission.manage")) throw new ServiceError("Nur der Ersteller kann die Mission verwerfen.", 403);
  await db.delete(mission).where(eq(mission.id, missionId));
}

export { createMission as c, discardMission as d, updateDetails as u, wizardData as w };
//# sourceMappingURL=mission-create.mjs.map
