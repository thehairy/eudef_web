import { aY as loadMaster, aR as catalogMap, aS as catalogLoadout, aZ as teamSet, aj as member, a_ as loadSlotList, a$ as loadPresets, dM as loadMissionSettings, nB as aarBlock, dp as listGameservers, aU as mission, F as ServiceError, mB as missionZeus, nC as missionLog, lv as missionUploadIds, b3 as deleteUploads, ba as sanitizeGroups, nD as LIMITS_FREE_KEY, nE as pendingState, nF as approvalIssues, nG as approvalContext, nH as slotAssignment, nI as slotGuest, iF as missionRejection, dT as operation, nJ as nextEventNo, bd as saveSlotList, nK as missionApproval, nL as normalizeBriefing, nM as briefing, nN as missionRequiredErrors, nO as missionDates, nP as scheduleErrors, nQ as normalizeSchedule, nR as mayUseMissionType, nS as gameServer, aV as missionDlc, aT as catalogDlc, nT as missionTraining, nU as writeMissionSkills, nV as missionUptier, lo as signup, bc as normalizeListRadio, nW as hasRadio, nX as defaultListRadio } from '../nitro/nitro.mjs';
import { n as sortByName } from './mission-admin.mjs';
import { m as modsetVersions } from './modset.mjs';
import { b as loadPublishedLanding } from './landing.mjs';
import { g as guestSettings } from './public-mission.mjs';
import { l as loadRadioDevices } from './radio.mjs';
import { asc, or, eq, isNull, and, max, inArray } from 'drizzle-orm';

async function wizardData(db, v) {
  const master = await loadMaster(db);
  const ownSlots = v.permissions.includes("slots.own");
  const [maps, loadouts, radios, sets, members] = await Promise.all([
    db.select().from(catalogMap).orderBy(asc(catalogMap.sort)),
    db.select().from(catalogLoadout).orderBy(asc(catalogLoadout.sort)),
    loadRadioDevices(db),
    db.select().from(teamSet).where(ownSlots ? or(eq(teamSet.ownerMemberId, v.id), isNull(teamSet.ownerMemberId)) : isNull(teamSet.ownerMemberId)).orderBy(asc(teamSet.sort)),
    db.select({ id: member.id, callsign: member.callsign }).from(member).where(and(eq(member.kind, "person"), isNull(member.dischargedOn))).orderBy(asc(member.callsign))
  ]);
  const teamSets = await Promise.all(sets.map(async (t) => {
    var _a;
    return { id: t.id, name: t.name, isStandard: t.isStandard, own: t.ownerMemberId !== null, disabled: t.disabled, radio: (_a = t.radio) != null ? _a : null, groups: await loadSlotList(db, { teamSetId: t.id }) };
  }));
  const presets = await loadPresets(db, null);
  const versions = await modsetVersions(db);
  const ownPresets = ownSlots ? await loadPresets(db, v.id) : [];
  return {
    maps: sortByName(maps).map((m) => ({ id: m.id, name: m.name, biome: m.biome, image: m.image })),
    loadouts: loadouts.map((l) => ({ id: l.id, name: l.name })),
    /** Modset-Versionen zur Auswahl, aktuelle zuerst */
    modsetVersions: versions.map((x) => ({ version: x.version, current: x.current, savedOn: x.savedOn })),
    /** Arma-3-Server zur Auswahl (ausgeblendete kommen mit, damit eine bestehende Wahl lesbar bleibt) */
    gameservers: (await listGameservers(db)).map((x) => ({ id: x.id, name: x.name, note: x.note, isDefault: x.isDefault, disabled: x.disabled })),
    dlcs: [...master.dlcs].map(([id, name]) => ({ id, name })),
    radios,
    roles: master.roleList,
    areas: master.areas.map((a) => ({ id: a.id, code: a.code, name: a.name, color: a.color })),
    limits: master.limits,
    /** Deaktivierte Team-Vorlagen kommen mit (`disabled`), weil Entwürfe und Überarbeitungen sie als Bezug für „Bereich geändert“ brauchen; angeboten werden sie nicht */
    teamSets,
    /** Deaktivierte Presets werden nirgends mehr angeboten */
    presets: presets.filter((p) => !p.disabled).map((p) => ({ ...p, own: false })).concat(ownPresets.filter((p) => !p.disabled).map((p) => ({ ...p, own: true }))),
    members,
    /** „Eigene Team-Vorlagen“: Gruppe/Trupp als eigene Vorlage speichern */
    canOwn: ownSlots,
    /** Überfälliger eigener AAR sperrt das Erstellen (AA-03, MI-06) */
    aarBlock: await aarBlock(db, v.id),
    /** Standard-Ablauf des Abends (Baustein „Nächste Einsätze“ der Landingpage), Vorlage für einen eigenen */
    scheduleDefault: guestSettings((await loadPublishedLanding(db)).page).steps,
    /** Standard-Vorlauf der UPs in Minuten vor Beginn (Adminpanel › Missionen › Einstellungen) */
    upDefaults: await loadMissionSettings(db).then((x) => ({ up1Before: x.up1Before, up2Before: x.up2Before }))
  };
}
function dates(i, ups) {
  const errors = missionRequiredErrors({ title: i.title, map: i.mapId ? "x" : i.mapName, date: i.date, end: i.end });
  if (!/^\d{1,2}:\d{2}$/.test(i.start)) errors.push("Beginn fehlt.");
  if (errors.length) throw new ServiceError(errors.join(" "), 400);
  const d = missionDates({ date: i.date, start: i.start, end: i.end, up1: i.up1 || null, up2: i.up2 || null }, ups);
  if (!d) throw new ServiceError("Datum oder Uhrzeit ung\xFCltig.", 400);
  if (d.up2 < d.up1) throw new ServiceError("Der 2nd UP muss nach dem 1st UP liegen.", 400);
  const opens = i.signupOpensAt ? new Date(i.signupOpensAt) : null;
  if (opens && Number.isNaN(opens.getTime())) throw new ServiceError("\u201EAnmeldung \xF6ffnet\u201C ist ung\xFCltig.", 400);
  if (Array.isArray(i.schedule)) {
    const bad = scheduleErrors(i.schedule.map((x) => {
      var _a, _b, _c;
      return { at: String((_a = x == null ? void 0 : x.at) != null ? _a : ""), title: String((_b = x == null ? void 0 : x.title) != null ? _b : ""), text: String((_c = x == null ? void 0 : x.text) != null ? _c : "") };
    }));
    if (bad.length) throw new ServiceError(bad.join(" "), 400);
  }
  return { ...d, opens, schedule: normalizeSchedule(i.schedule) };
}
async function validRefs(tx, i, keepServerId = null) {
  var _a, _b, _c, _d;
  const mv = (_b = (_a = i.modsetVersion) == null ? void 0 : _a.trim()) != null ? _b : "";
  if (mv && !(await modsetVersions(tx)).some((x) => x.version === mv)) throw new ServiceError(`Modset-Version ${mv} gibt es nicht (mehr).`, 400);
  if (i.gameServerId !== void 0 && i.gameServerId !== null) {
    if (!Number.isInteger(i.gameServerId)) throw new ServiceError("Unbekannter Gameserver.", 400);
    const [srv] = await tx.select({ id: gameServer.id, disabled: gameServer.disabled }).from(gameServer).where(eq(gameServer.id, i.gameServerId));
    if (!srv) throw new ServiceError("Diesen Gameserver gibt es nicht (mehr).", 400);
    if (srv.disabled && i.gameServerId !== keepServerId) throw new ServiceError("Dieser Gameserver ist ausgeblendet.", 400);
  }
  if (!i.zeusIds.length) throw new ServiceError("Bitte einen Hauptzeus w\xE4hlen.", 400);
  const ids = [.../* @__PURE__ */ new Set([...i.zeusIds, ...i.builderId ? [i.builderId] : [], ...((_c = i.training) == null ? void 0 : _c.trainerId) ? [i.training.trainerId] : []])];
  const found = await tx.select({ id: member.id }).from(member).where(inArray(member.id, ids));
  if (found.length !== ids.length) throw new ServiceError("Unbekanntes Mitglied bei Zeus oder Missionsbauer.", 400);
  if (i.type === "training" && !((_d = i.training) == null ? void 0 : _d.areaId)) throw new ServiceError("Ausbildung: Bitte einen Bereich w\xE4hlen.", 400);
}
async function writeDetails(tx, missionId, i) {
  var _a, _b;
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
  await writeMissionSkills(tx, missionId, i.type === "training" ? (_b = (_a = i.training) == null ? void 0 : _a.skills) != null ? _b : [] : []);
}
async function writeUps(tx, missionId, up1, up2) {
  await tx.delete(missionUptier).where(eq(missionUptier.missionId, missionId));
  await tx.insert(missionUptier).values([{ missionId, stage: 1, at: up1 }, { missionId, stage: 2, at: up2 }]);
}
async function createMission(db, v, input, now = /* @__PURE__ */ new Date()) {
  if (!v.permissions.includes("mission.create")) throw new ServiceError("Keine Berechtigung, Missionen zu erstellen.", 403);
  assertMissionType(v, input.type);
  const limitsFree = input.limitsFree === true;
  const limitsOverridden = input.limitsOverridden || limitsFree;
  const block = await aarBlock(db, v.id, now);
  if (block) throw new ServiceError(`Dein AAR zu \u201E${block.title}\u201C ist \xFCberf\xE4llig. Erst den AAR ver\xF6ffentlichen, dann eine neue Mission anlegen.`, 409);
  const d = dates(input, await loadMissionSettings(db));
  for (let attempt = 1; ; attempt++) {
    try {
      return await createOnce();
    } catch (e) {
      if (attempt >= 3 || !isEventNoClash(e)) throw e;
    }
  }
  function createOnce() {
    return db.transaction(async (tx) => {
      var _a, _b, _c, _d, _e, _f, _g, _h, _i, _j, _k, _l, _m;
      await validRefs(tx, input);
      const master = await loadMaster(tx);
      const groups = sanitizeGroups(input.useFixedHolders !== false ? input.groups : withoutFixedHolders(input.groups), master);
      if (!groups.some((g) => g.slots.length)) throw new ServiceError("Die Slotliste ist leer.", 400);
      const ref = input.teamSetId ? await loadSlotList(tx, { teamSetId: input.teamSetId }) : null;
      const preApproved = limitsFree && v.permissions.includes("mission.approve") ? [LIMITS_FREE_KEY] : [];
      const ps = pendingState(approvalIssues(groups, limitsOverridden, ref, approvalContext(master), limitsFree), preApproved);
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
        modsetVersion: (_b = (_a = input.modsetVersion) == null ? void 0 : _a.trim()) != null ? _b : "",
        gameServerId: (_c = input.gameServerId) != null ? _c : null,
        announceNote: (_e = (_d = input.announceNote) == null ? void 0 : _d.trim().slice(0, 1e3)) != null ? _e : "",
        reminderNote: (_g = (_f = input.reminderNote) == null ? void 0 : _f.trim().slice(0, 1e3)) != null ? _g : "",
        reminder2Note: (_i = (_h = input.reminder2Note) == null ? void 0 : _h.trim().slice(0, 1e3)) != null ? _i : "",
        builderId: input.builderId,
        signupOpensAt: d.opens,
        schedule: d.schedule,
        publishedAt: status === "published" ? now : null,
        limitsOverridden,
        limitsFree,
        approvalNote: status === "pending_approval" ? ((_j = input.approvalNote) != null ? _j : "").trim().slice(0, 1e3) : "",
        approvalNoteById: status === "pending_approval" && ((_k = input.approvalNote) == null ? void 0 : _k.trim()) ? v.id : null,
        sourceTeamSetId: input.teamSetId,
        radio: await missionRadio(tx, input, groups),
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
        await tx.delete(slotGuest).where(eq(slotGuest.missionId, id));
        await tx.update(missionRejection).set({ seenAt: now }).where(eq(missionRejection.missionId, id));
      } else {
        const [a] = await tx.select({ n: max(mission.eventNo) }).from(mission);
        const [b] = await tx.select({ n: max(operation.eventNo) }).from(operation);
        const eventNo = nextEventNo([(_l = a == null ? void 0 : a.n) != null ? _l : null, (_m = b == null ? void 0 : b.n) != null ? _m : null]);
        id = (await tx.insert(mission).values({ ...values, eventNo, createdById: v.id }))[0].insertId;
      }
      await writeDetails(tx, id, input);
      await writeUps(tx, id, d.up1, d.up2);
      await saveSlotList(tx, { missionId: id }, groups);
      if (!ps.pending) {
        const self = preApproved.length ? { approvedById: v.id, approvedAt: now } : { approvedById: null, approvedAt: null };
        await tx.insert(missionApproval).values({ missionId: id, snapshot: groups, approvedKeys: preApproved, ...self }).onDuplicateKeyUpdate({ set: { snapshot: groups, approvedKeys: preApproved, ...self } });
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
async function missionRadio(db, input, groups) {
  if (input.radio !== void 0) return input.radio ? normalizeListRadio(input.radio) : null;
  if (input.teamSetId) {
    const [t] = await db.select({ radio: teamSet.radio }).from(teamSet).where(eq(teamSet.id, input.teamSetId));
    if (t == null ? void 0 : t.radio) return normalizeListRadio(t.radio);
  }
  return hasRadio(groups, null) ? defaultListRadio(await loadRadioDevices(db)) : null;
}
function assertMissionType(v, type) {
  if (mayUseMissionType(v.permissions, type)) return;
  throw new ServiceError(`F\xFCr ${type === "training" ? "Ausbildungen" : "Man\xF6ver"} fehlt dir die Funktion \u201E${type === "training" ? "Ausbildungen erstellen" : "Man\xF6ver erstellen"}\u201C.`, 403);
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
  const d = dates(input, await loadMissionSettings(db));
  return db.transaction(async (tx) => {
    const [m] = await tx.select().from(mission).where(eq(mission.id, missionId)).for("update");
    if (!m) throw new ServiceError("Mission nicht gefunden.", 404);
    const zeus = (await tx.select().from(missionZeus).where(eq(missionZeus.missionId, missionId))).map((z2) => z2.memberId);
    const may = v.permissions.includes("mission.manage") || zeus.includes(v.id) || m.builderId === v.id || m.status === "ended" && v.permissions.includes("event.edit");
    if (!may) throw new ServiceError("Event-Details bearbeiten d\xFCrfen Zeus, Missionsbauer und \u201EAlle Missionen verwalten\u201C.", 403);
    const stored = (await tx.select().from(missionZeus).where(eq(missionZeus.missionId, missionId)).orderBy(asc(missionZeus.position))).map((z2) => z2.memberId);
    input = { ...input, zeusIds: stored.length ? stored : input.zeusIds, builderId: m.builderId };
    if (input.type !== m.type) assertMissionType(v, input.type);
    await validRefs(tx, input, m.gameServerId);
    await tx.update(mission).set({
      type: input.type,
      title: input.title.trim().slice(0, 255),
      startsAt: d.startsAt,
      endsAt: d.endsAt,
      // Ende in die Zukunft verschoben: die abgeschlossene (noch nicht ausgewertete) Mission läuft wieder
      ...m.status === "published" && m.closedAt && d.endsAt > now ? { closedAt: null } : {},
      mapId: input.mapId,
      mapName: input.mapId ? "" : input.mapName.trim().slice(0, 128),
      loadoutId: input.loadoutId,
      ...input.modsetVersion !== void 0 ? { modsetVersion: input.modsetVersion.trim() } : {},
      ...input.gameServerId !== void 0 ? { gameServerId: input.gameServerId } : {},
      ...input.announceNote !== void 0 ? { announceNote: input.announceNote.trim().slice(0, 1e3) } : {},
      ...input.reminderNote !== void 0 ? { reminderNote: input.reminderNote.trim().slice(0, 1e3) } : {},
      ...input.reminder2Note !== void 0 ? { reminder2Note: input.reminder2Note.trim().slice(0, 1e3) } : {},
      builderId: input.builderId,
      signupOpensAt: d.opens,
      ...input.schedule !== void 0 ? { schedule: d.schedule } : {}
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
  const files = await missionUploadIds(db, missionId);
  await db.delete(mission).where(eq(mission.id, missionId));
  await deleteUploads(db, files);
}

export { createMission as c, discardMission as d, updateDetails as u, wizardData as w };
//# sourceMappingURL=mission-create.mjs.map
