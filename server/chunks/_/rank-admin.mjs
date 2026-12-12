import { dV as activeCalcRules, eS as missionAverage, dS as rankGroup, cu as rankTrack, aB as rank, aj as member, cv as career, dU as loadPromotionAreaLabels, dX as insigniaOf, b3 as deleteUploads, L as auditLog, F as ServiceError, b5 as storeUpload, ex as dropRoleMappingsOf } from '../nitro/nitro.mjs';
import { asc, count, eq, and, max } from 'drizzle-orm';

const INSIGNIA_TYPES = ["image/png", "image/webp", "image/jpeg", "image/svg+xml", "image/gif"];
const INSIGNIA_MAX_BYTES = 1024 * 1024;
const fmtH = (n) => (Math.round(n * 10) / 10).toString().replace(".", ",");
async function rankAdminData(db) {
  const calc = await activeCalcRules(db);
  const { rankDays } = calc.promotion;
  const [ms, groups, tracks, ranks, holders, careers, labels] = await Promise.all([
    missionAverage(db, calc),
    db.select().from(rankGroup).orderBy(asc(rankGroup.sort), asc(rankGroup.id)),
    db.select().from(rankTrack).orderBy(asc(rankTrack.sort), asc(rankTrack.id)),
    db.select().from(rank).orderBy(asc(rank.sort), asc(rank.id)),
    db.select({ rankId: member.rankId, n: count() }).from(member).groupBy(member.rankId),
    db.select({ id: career.id, name: career.name }).from(career),
    loadPromotionAreaLabels(db)
  ]);
  const avg = ms.avg;
  const heldBy = (id) => {
    var _a, _b;
    return (_b = (_a = holders.find((h) => h.rankId === id)) == null ? void 0 : _a.n) != null ? _b : 0;
  };
  return {
    avg,
    /** Kürzel und Namen der Bereiche aus 06.2 */
    labels,
    avgText: `${fmtH(avg)} h`,
    msText: `${ms.mainEvents} Hauptevents${ms.countedOffDuties ? ` + ${ms.countedOffDuties} gewertete Offduties` : ""}`,
    groups: groups.map((g) => ({ id: g.id, name: g.name, color: g.color })),
    tracks: tracks.map((t) => {
      var _a, _b;
      return {
        id: t.id,
        name: t.name,
        career: (_b = (_a = careers.find((c) => c.id === t.careerId)) == null ? void 0 : _a.name) != null ? _b : "\u2014",
        ranks: ranks.filter((r) => r.trackId === t.id).map((r) => {
          var _a2, _b2, _c;
          const row = { kiHours: Number(r.kiHours), minTimeFactor: r.minTimeFactor == null ? null : Number(r.minTimeFactor), fixedMinDays: r.fixedMinDays, fixedRegularDays: r.fixedRegularDays };
          const dd = rankDays(row, avg);
          const raw = avg > 0 ? row.kiHours / avg * 7 : null;
          let calc2 = row.minTimeFactor == null ? "Kein Faktor (\u201E/\u201C): wird unabh\xE4ngig von Mindest- und Regul\xE4rzeit vergeben." : raw == null ? "Kein Mittelwert vorhanden." : `Formel: ${fmtH(row.kiHours)} h \xF7 ${fmtH(avg)} h \xD7 7 = ${Math.round(raw)} Tage regul\xE4r \xB7 \xD7 ${String(row.minTimeFactor).replace(".", ",")} = ${Math.round(raw * row.minTimeFactor)} Tage Mindestzeit`;
          if (dd == null ? void 0 : dd.fixed) calc2 += " \xB7 Feste Tage ersetzen die Formel.";
          const n = heldBy(r.id);
          return {
            id: r.id,
            name: r.name,
            abbr: r.abbr,
            groupId: r.groupId,
            kiHours: Number(r.kiHours),
            kiTotalHours: Number(r.kiTotalHours),
            leadHours: Number(r.leadHours),
            platoonLeadHours: Number(r.platoonLeadHours),
            missionSupportHours: Number(r.missionSupportHours),
            minTimeFactor: row.minTimeFactor,
            fixedMinDays: r.fixedMinDays,
            fixedRegularDays: r.fixedRegularDays,
            appointment: r.appointment,
            func: r.func,
            note: r.note,
            extraRequirement: r.extraRequirement,
            insignia: insigniaOf(r),
            uploaded: !!((_a2 = r.insignia) == null ? void 0 : _a2.startsWith("/api/ranks/")),
            holders: n,
            days: dd ? `${(_b2 = dd.min) != null ? _b2 : "\u2014"} / ${(_c = dd.reg) != null ? _c : "\u2014"} T` : "ohne Zeitvorgabe",
            fixed: !!(dd == null ? void 0 : dd.fixed),
            calc: calc2
          };
        })
      };
    })
  };
}
async function applyRankAction(db, actor, a) {
  const result = await runRank(db, a);
  await db.insert(auditLog).values({ actorId: actor.id, action: `ranks.${a.type}`, entity: "rank", entityId: "id" in a ? String(a.id) : result.id ? String(result.id) : null, data: a });
  return result;
}
async function swap(list, id, dir, write) {
  const i = list.findIndex((x) => x.id === id);
  if (i < 0) throw new ServiceError("Nicht gefunden.", 404);
  const j = i + dir;
  if (j < 0 || j >= list.length) return;
  const next = [...list];
  [next[i], next[j]] = [next[j], next[i]];
  for (const [sort, x] of next.entries()) await write(x.id, sort);
}
async function runRank(db, a) {
  var _a, _b, _c, _d;
  switch (a.type) {
    case "rank.create": {
      const name = a.name.trim();
      if (!name) throw new ServiceError("Bitte einen Rangnamen eingeben.");
      const [dup] = await db.select({ id: rank.id }).from(rank).where(and(eq(rank.trackId, a.trackId), eq(rank.name, name)));
      if (dup) throw new ServiceError("Diesen Rang gibt es in dieser Laufbahn schon.");
      const [last] = await db.select({ m: max(rank.sort) }).from(rank).where(eq(rank.trackId, a.trackId));
      const [lastRow] = await db.select({ groupId: rank.groupId }).from(rank).where(eq(rank.trackId, a.trackId)).orderBy(asc(rank.sort)).limit(1);
      const groupId = (_b = lastRow == null ? void 0 : lastRow.groupId) != null ? _b : (_a = (await db.select({ id: rankGroup.id }).from(rankGroup).orderBy(asc(rankGroup.sort)).limit(1))[0]) == null ? void 0 : _a.id;
      if (!groupId) throw new ServiceError("Es gibt keine Ranggruppe.");
      const [res] = await db.insert(rank).values({ trackId: a.trackId, groupId, name, sort: ((_c = last == null ? void 0 : last.m) != null ? _c : -1) + 1 });
      return { id: res.insertId };
    }
    case "rank.update": {
      const name = a.name.trim();
      if (!name) throw new ServiceError("Der Rangname darf nicht leer sein.");
      const [r] = await db.select().from(rank).where(eq(rank.id, a.id));
      if (!r) throw new ServiceError("Diesen Rang gibt es nicht.", 404);
      const [dup] = await db.select({ id: rank.id }).from(rank).where(and(eq(rank.trackId, r.trackId), eq(rank.name, name)));
      if (dup && dup.id !== a.id) throw new ServiceError("Diesen Rang gibt es in dieser Laufbahn schon.");
      if (a.minTimeFactor != null && !(a.minTimeFactor > 0 && a.minTimeFactor <= 1)) throw new ServiceError("Der Faktor liegt zwischen 0 und 1 (leer = \u201E/\u201C).");
      await db.update(rank).set({
        name,
        // Standardabzeichen hängen am Rangnamen (insigniaOf): beim Umbenennen den Pfad festschreiben, sonst geht das Bild verloren
        ...!r.insignia && name !== r.name ? { insignia: insigniaOf(r) } : {},
        abbr: a.abbr.trim(),
        groupId: a.groupId,
        kiHours: a.kiHours,
        kiTotalHours: a.kiTotalHours,
        leadHours: a.leadHours,
        platoonLeadHours: a.platoonLeadHours,
        missionSupportHours: a.missionSupportHours,
        minTimeFactor: a.minTimeFactor,
        fixedMinDays: a.fixedMinDays,
        fixedRegularDays: a.fixedRegularDays,
        appointment: a.appointment,
        func: a.func.trim(),
        note: a.note.trim(),
        extraRequirement: a.extraRequirement.trim()
      }).where(eq(rank.id, a.id));
      return {};
    }
    case "rank.move": {
      const [r] = await db.select({ trackId: rank.trackId }).from(rank).where(eq(rank.id, a.id));
      if (!r) throw new ServiceError("Diesen Rang gibt es nicht.", 404);
      const list = await db.select({ id: rank.id }).from(rank).where(eq(rank.trackId, r.trackId)).orderBy(asc(rank.sort), asc(rank.id));
      await swap(list, a.id, a.dir, (id, sort) => db.update(rank).set({ sort }).where(eq(rank.id, id)));
      return {};
    }
    case "rank.delete": {
      const [h] = await db.select({ n: count() }).from(member).where(eq(member.rankId, a.id));
      if (((_d = h == null ? void 0 : h.n) != null ? _d : 0) > 0) throw new ServiceError(`L\xF6schen erst m\xF6glich, wenn niemand diesen Rang tr\xE4gt (${h.n}).`);
      try {
        await db.transaction(async (tx) => {
          await dropRoleMappingsOf(tx, { rankIds: [a.id] });
          await tx.delete(rank).where(eq(rank.id, a.id));
        });
      } catch {
        throw new ServiceError("Der Rang wird noch verwendet (Bef\xF6rderungen, Dienstposten oder Regeln).");
      }
      return {};
    }
    case "group.move": {
      const list = await db.select({ id: rankGroup.id }).from(rankGroup).orderBy(asc(rankGroup.sort), asc(rankGroup.id));
      await swap(list, a.id, a.dir, (id, sort) => db.update(rankGroup).set({ sort }).where(eq(rankGroup.id, id)));
      return {};
    }
  }
}
async function setInsignia(db, actor, rankId, mime, base64) {
  if (!INSIGNIA_TYPES.includes(mime)) throw new ServiceError("Bitte ein Bild w\xE4hlen (PNG, WebP, JPG oder SVG).");
  const bytes = Math.floor(base64.length * 3 / 4);
  if (bytes > INSIGNIA_MAX_BYTES) throw new ServiceError("Das Bild ist gr\xF6\xDFer als 1 MB.");
  const [r] = await db.select({ id: rank.id, old: rank.insigniaUploadId }).from(rank).where(eq(rank.id, rankId));
  if (!r) throw new ServiceError("Diesen Rang gibt es nicht.", 404);
  const uploadId = await storeUpload(db, { kind: "rank_insignia", mime, data: Buffer.from(base64, "base64"), uploadedById: actor.id });
  await db.update(rank).set({ insignia: `/api/ranks/${rankId}/insignia?v=${Date.now().toString(36)}`, insigniaUploadId: uploadId }).where(eq(rank.id, rankId));
  await deleteUploads(db, [r.old]);
  await db.insert(auditLog).values({ actorId: actor.id, action: "ranks.insignia", entity: "rank", entityId: String(rankId), data: { mime, bytes } });
}
async function removeInsignia(db, actor, rankId) {
  const [r] = await db.select({ old: rank.insigniaUploadId }).from(rank).where(eq(rank.id, rankId));
  await db.update(rank).set({ insignia: null, insigniaUploadId: null }).where(eq(rank.id, rankId));
  await deleteUploads(db, [r == null ? void 0 : r.old]);
  await db.insert(auditLog).values({ actorId: actor.id, action: "ranks.insignia.remove", entity: "rank", entityId: String(rankId), data: {} });
}

export { rankAdminData as a, applyRankAction as b, removeInsignia as r, setInsignia as s };
//# sourceMappingURL=rank-admin.mjs.map
