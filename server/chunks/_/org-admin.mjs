import { bU as loadRanks, el as orgDepartment, em as orgSection, en as orgPostSlot, eo as loadOrgUnits, ep as loadPosts, eq as loadPeople, cv as career, er as onboardingStep, es as compareByRank, et as careerRule, eu as careerReadyMap, dQ as area, cu as rankTrack, ev as takeoverRank, L as auditLog, ew as setTakeoverRank, F as ServiceError, aj as member, ex as dropRoleMappingsOf, ey as memberPost, cx as orgUnit, ez as postDeleteBlocker, cw as post, eA as postCareer, eB as orgUnitDeleteBlocker, e4 as grantLog, eC as oeLeadPostName, eD as oeShortName, eE as permission, eF as OE_LEAD_DEFAULT_PERMISSIONS, eG as permissionGrant, eH as requirementIssues, eI as today, eJ as recordEntry } from '../nitro/nitro.mjs';
import { d as dropGrantsOf, e as ensurePermissionCatalog } from './rights.mjs';
import { asc, eq, and, isNull, inArray, max } from 'drizzle-orm';

async function orgAdminData(db) {
  const ranks = await loadRanks(db);
  const [departments, sections, slots, units, posts, people, careers, steps] = await Promise.all([
    db.select().from(orgDepartment).orderBy(asc(orgDepartment.sort), asc(orgDepartment.id)),
    db.select().from(orgSection).orderBy(asc(orgSection.sort), asc(orgSection.id)),
    db.select().from(orgPostSlot),
    loadOrgUnits(db),
    loadPosts(db),
    loadPeople(db, { ranks }),
    db.select({ id: career.id, name: career.name, exemptFromDrills: career.exemptFromDrills }).from(career).orderBy(asc(career.sort)),
    db.select({ id: onboardingStep.id, text: onboardingStep.text }).from(onboardingStep).orderBy(asc(onboardingStep.sort), asc(onboardingStep.id))
  ]);
  const current = people.filter((p) => !p.dischargedOn).sort(compareByRank);
  const [rules, ready, areas, tracks, takeover] = await Promise.all([
    db.select().from(careerRule),
    careerReadyMap(db, current.map((p) => p.id)),
    db.select({ id: area.id, name: area.name }).from(area).orderBy(asc(area.sort), asc(area.id)),
    db.select({ careerId: rankTrack.careerId }).from(rankTrack),
    takeoverRank(db).catch(() => null)
  ]);
  const unassigned = units.find((u) => u.kind === "unassigned");
  const oeLeadPosts = new Set(units.map((u) => u.leadPostId).filter(Boolean));
  return {
    departments: departments.map((d) => ({
      id: d.id,
      kind: d.kind,
      code: d.code,
      staffCode: d.staffCode,
      name: d.name,
      echelon: d.echelon,
      leadPostIds: slots.filter((sl) => sl.departmentId === d.id && !sl.sectionId).map((sl) => sl.postId),
      sections: sections.filter((x) => x.departmentId === d.id).map((x) => ({ id: x.id, name: x.name }))
    })),
    orgUnits: units.map((u) => ({
      id: u.id,
      kind: u.kind,
      name: u.name,
      color: u.color,
      leadPostId: u.leadPostId,
      memberCount: current.filter((p) => {
        var _a;
        return ((_a = p.orgUnitId) != null ? _a : unassigned == null ? void 0 : unassigned.id) === u.id;
      }).length,
      leadIds: u.leadPostId ? current.filter((p) => p.postIds.includes(u.leadPostId)).map((p) => p.id) : []
    })),
    posts: posts.map((p) => {
      var _a, _b, _c, _d;
      const slot = slots.find((sl) => sl.postId === p.id);
      return {
        id: p.id,
        name: p.name,
        minRankId: p.minRankId,
        careerIds: p.careerIds,
        departmentId: (_a = slot == null ? void 0 : slot.departmentId) != null ? _a : null,
        sectionId: (_b = slot == null ? void 0 : slot.sectionId) != null ? _b : null,
        title: (_c = slot == null ? void 0 : slot.title) != null ? _c : "",
        target: (_d = slot == null ? void 0 : slot.target) != null ? _d : 0,
        holderIds: current.filter((h) => h.postIds.includes(p.id)).map((h) => h.id),
        isOeLead: oeLeadPosts.has(p.id)
      };
    }),
    ranks: ranks.list.map((r) => ({ id: r.id, name: r.name, group: r.group, track: r.trackName })),
    careers: careers.map((c) => {
      var _a, _b, _c, _d;
      const r = rules.find((x) => x.careerId === c.id);
      const fixed = c.name === "Anw\xE4rter" || c.name === "Reservist";
      const members = current.filter((p) => p.career === c.name).length;
      return {
        id: c.id,
        name: c.name,
        fixed,
        members,
        canDelete: !fixed && !members && !tracks.some((t) => t.careerId === c.id) && !people.some((p) => p.career === c.name),
        rule: {
          minRankId: (_a = r == null ? void 0 : r.minRankId) != null ? _a : null,
          operationHours: (r == null ? void 0 : r.operationHours) == null ? null : Number(r.operationHours),
          operationAreaId: (_b = r == null ? void 0 : r.operationAreaId) != null ? _b : null,
          trainingHours: (r == null ? void 0 : r.trainingHours) == null ? null : Number(r.trainingHours),
          trainingAreaId: (_c = r == null ? void 0 : r.trainingAreaId) != null ? _c : null,
          serviceDays: (_d = r == null ? void 0 : r.serviceDays) != null ? _d : null
        },
        ready: current.filter((p) => {
          var _a2;
          return (_a2 = ready.get(p.id)) == null ? void 0 : _a2.some((x) => x.id === c.id);
        }).map((p) => ({ id: p.id, callsign: p.callsign }))
      };
    }),
    areas,
    people: current.map((p) => ({ id: p.id, callsign: p.callsign, career: p.career, rankId: p.rankId })),
    steps,
    /* Rang nach der Übernahme in die Mannschaft (AD-22); configured=false: Standard „Jäger“ */
    takeoverRank: takeover
  };
}
const nonEmpty = (v, what) => {
  const t = v.trim();
  if (!t) throw new ServiceError(`${what} darf nicht leer sein.`);
  return t;
};
async function move(list, id, dir, write) {
  const i = list.findIndex((x) => x.id === id);
  if (i < 0) throw new ServiceError("Nicht gefunden.", 404);
  const j = i + dir;
  if (j < 0 || j >= list.length) return;
  const next = [...list];
  [next[i], next[j]] = [next[j], next[i]];
  for (const [sort, x] of next.entries()) await write(x.id, sort);
}
async function nextSort(db, table) {
  var _a;
  const [row] = await db.select({ m: max(table.sort) }).from(table);
  return ((_a = row == null ? void 0 : row.m) != null ? _a : -1) + 1;
}
async function setHolders(db, actor, postId, memberIds, confirm) {
  const ranks = await loadRanks(db);
  const [posts, people] = await Promise.all([loadPosts(db), loadPeople(db, { ranks })]);
  const post = posts.find((p) => p.id === postId);
  if (!post) throw new ServiceError("Diesen Dienstposten gibt es nicht.", 404);
  const wanted = [...new Set(memberIds)];
  const current = people.filter((p) => p.postIds.includes(postId)).map((p) => p.id);
  const added = people.filter((p) => wanted.includes(p.id) && !current.includes(p.id));
  if (added.length !== wanted.filter((id) => !current.includes(id)).length) throw new ServiceError("Unbekannte Person.");
  if (added.some((p) => p.dischargedOn)) throw new ServiceError("Entlassene k\xF6nnen keinen Dienstposten bekommen.");
  const removed = people.filter((p) => current.includes(p.id) && !wanted.includes(p.id));
  const issues = added.flatMap((p) => requirementIssues(post, p, ranks).map((i) => `${p.callsign}: ${i} fehlt`));
  if (issues.length && !confirm) throw new ServiceError("Voraussetzungen nicht erf\xFCllt. Trotzdem vergeben?", 409, issues);
  const day = today();
  await db.transaction(async (tx) => {
    if (removed.length) await tx.delete(memberPost).where(and(eq(memberPost.postId, postId), inArray(memberPost.memberId, removed.map((p) => p.id))));
    if (added.length) await tx.insert(memberPost).values(added.map((p) => ({ memberId: p.id, postId, since: day })));
    const entries = [
      ...removed.map((p) => ({ memberId: p.id, text: `Dienstposten abgegeben: ${post.name}.` })),
      ...added.map((p) => {
        const miss = requirementIssues(post, p, ranks);
        return { memberId: p.id, text: `Dienstposten \xFCbernommen: ${post.name}${miss.length ? ` (trotz fehlender Voraussetzung: ${miss.join(", ")})` : ""}.` };
      })
    ];
    if (entries.length) {
      await tx.insert(recordEntry).values(entries.map((e) => ({ ...e, date: day, kind: "DIENSTPOSTEN", byId: actor.id, byName: actor.callsign })));
    }
  });
  return { added: added.map((p) => p.id), removed: removed.map((p) => p.id), confirmed: issues };
}
async function applyOrgAction(db, actor, a) {
  const result = await run(db, actor, a);
  await db.insert(auditLog).values({ actorId: actor.id, action: `org.${a.type}`, entity: "org", entityId: "id" in a ? String(a.id) : result.id ? String(result.id) : null, data: a });
  return result;
}
async function run(db, actor, a) {
  var _a, _b;
  switch (a.type) {
    /* ---------------------------------------------------------- Organigramm (AD-17) */
    case "department.create": {
      const [res] = await db.insert(orgDepartment).values({ kind: "staff", name: nonEmpty(a.name, "Der Name"), code: a.code.trim(), staffCode: a.staffCode.trim(), sort: await nextSort(db, orgDepartment) });
      return { id: res.insertId };
    }
    case "department.update": {
      await db.update(orgDepartment).set({ name: nonEmpty(a.name, "Der Name"), code: a.code.trim(), staffCode: a.staffCode.trim(), echelon: ((_a = a.echelon) == null ? void 0 : _a.trim()) || null }).where(eq(orgDepartment.id, a.id));
      return {};
    }
    case "department.lead": {
      const [d] = await db.select({ kind: orgDepartment.kind }).from(orgDepartment).where(eq(orgDepartment.id, a.id)).limit(1);
      if (!d) throw new ServiceError("Diese Abteilung gibt es nicht.", 404);
      await db.transaction(async (tx) => {
        await tx.update(orgPostSlot).set({ departmentId: null }).where(and(eq(orgPostSlot.departmentId, a.id), isNull(orgPostSlot.sectionId)));
        for (const postId of a.postIds) {
          const [existing] = await tx.select({ id: orgPostSlot.id }).from(orgPostSlot).where(eq(orgPostSlot.postId, postId)).limit(1);
          if (existing) await tx.update(orgPostSlot).set({ departmentId: a.id, sectionId: null }).where(eq(orgPostSlot.id, existing.id));
          else await tx.insert(orgPostSlot).values({ postId, departmentId: a.id, target: 1 });
        }
      });
      return {};
    }
    case "department.move": {
      const list = await db.select({ id: orgDepartment.id }).from(orgDepartment).orderBy(asc(orgDepartment.sort), asc(orgDepartment.id));
      await move(list, a.id, a.dir, (id, sort) => db.update(orgDepartment).set({ sort }).where(eq(orgDepartment.id, id)));
      return {};
    }
    case "department.delete": {
      const [d] = await db.select({ kind: orgDepartment.kind }).from(orgDepartment).where(eq(orgDepartment.id, a.id)).limit(1);
      if (!d) throw new ServiceError("Diese Abteilung gibt es nicht.", 404);
      if (d.kind !== "staff") throw new ServiceError("F\xFChrung und \u201EZ\xFCge / OEs\u201C bleiben immer bestehen.", 409);
      await db.transaction(async (tx) => {
        await tx.update(orgPostSlot).set({ departmentId: null, sectionId: null }).where(eq(orgPostSlot.departmentId, a.id));
        await tx.delete(orgDepartment).where(eq(orgDepartment.id, a.id));
      });
      return {};
    }
    case "section.create": {
      const [d] = await db.select({ kind: orgDepartment.kind }).from(orgDepartment).where(eq(orgDepartment.id, a.departmentId)).limit(1);
      if (!d) throw new ServiceError("Diese Abteilung gibt es nicht.", 404);
      if (d.kind === "oe") throw new ServiceError("Die Einheiten von \u201EZ\xFCge / OEs\u201C sind die OEs selbst (Reiter \u201EOEs\u201C).", 409);
      const [row] = await db.select({ m: max(orgSection.sort) }).from(orgSection).where(eq(orgSection.departmentId, a.departmentId));
      const [res] = await db.insert(orgSection).values({ departmentId: a.departmentId, name: a.name.trim(), sort: ((_b = row == null ? void 0 : row.m) != null ? _b : -1) + 1 });
      return { id: res.insertId };
    }
    case "section.update":
      await db.update(orgSection).set({ name: a.name.trim() }).where(eq(orgSection.id, a.id));
      return {};
    case "section.move": {
      const [sec] = await db.select({ departmentId: orgSection.departmentId }).from(orgSection).where(eq(orgSection.id, a.id)).limit(1);
      if (!sec) throw new ServiceError("Diese Einheit gibt es nicht.", 404);
      const list = await db.select({ id: orgSection.id }).from(orgSection).where(eq(orgSection.departmentId, sec.departmentId)).orderBy(asc(orgSection.sort), asc(orgSection.id));
      await move(list, a.id, a.dir, (id, sort) => db.update(orgSection).set({ sort }).where(eq(orgSection.id, id)));
      return {};
    }
    case "section.delete":
      await db.transaction(async (tx) => {
        await tx.update(orgPostSlot).set({ departmentId: null, sectionId: null }).where(eq(orgPostSlot.sectionId, a.id));
        await tx.delete(orgSection).where(eq(orgSection.id, a.id));
      });
      return {};
    /* ---------------------------------------------------------- OEs (AD-18, AD-19) */
    case "unit.create": {
      const name = nonEmpty(a.name, "Der Name");
      const postName = oeLeadPostName(name);
      const [dupe] = await db.select({ id: post.id }).from(post).where(eq(post.name, postName)).limit(1);
      if (dupe) throw new ServiceError(`Den Dienstposten \u201E${postName}\u201C gibt es schon.`, 409);
      await ensurePermissionCatalog(db);
      const perms = await db.select({ id: permission.id, name: permission.name }).from(permission).where(inArray(permission.key, [...OE_LEAD_DEFAULT_PERMISSIONS]));
      const unitSort = await nextSort(db, orgUnit);
      const postSort = await nextSort(db, post);
      return db.transaction(async (tx) => {
        const [p] = await tx.insert(post).values({ name: postName, sort: postSort });
        const [u] = await tx.insert(orgUnit).values({ kind: a.reserve ? "reserve" : "oe", name, color: a.color, leadPostId: p.insertId, sort: unitSort });
        if (perms.length) await tx.insert(permissionGrant).values(perms.map((x) => ({ permissionId: x.id, postId: p.insertId })));
        await tx.insert(grantLog).values({ actorId: actor.id, text: `Dienstposten ${postName}: Standardrechte der OE-Leitung vergeben (${perms.map((x) => x.name).join(", ")})`, data: { post: p.insertId } });
        await tx.update(orgUnit).set({ sort: unitSort + 1 }).where(eq(orgUnit.kind, "unassigned"));
        return { id: u.insertId };
      });
    }
    case "unit.update": {
      const [u] = await db.select().from(orgUnit).where(eq(orgUnit.id, a.id)).limit(1);
      if (!u) throw new ServiceError("Diese OE gibt es nicht.", 404);
      const name = nonEmpty(a.name, "Der Name");
      if (u.kind === "unassigned" && name !== u.name) throw new ServiceError("\u201EOhne Zuordnung\u201C l\xE4sst sich nicht umbenennen.", 409);
      await db.transaction(async (tx) => {
        await tx.update(orgUnit).set({ name, color: a.color }).where(eq(orgUnit.id, a.id));
        if (u.leadPostId && name !== u.name) await tx.update(post).set({ name: oeLeadPostName(name) }).where(eq(post.id, u.leadPostId));
      });
      return {};
    }
    case "unit.lead": {
      const [u] = await db.select().from(orgUnit).where(eq(orgUnit.id, a.id)).limit(1);
      if (!u) throw new ServiceError("Diese OE gibt es nicht.", 404);
      if (!u.leadPostId) throw new ServiceError(`\u201E${oeShortName(u.name)}\u201C hat keine Leitung.`, 409);
      await setHolders(db, actor, u.leadPostId, a.memberIds, a.confirm);
      return {};
    }
    case "unit.move": {
      const list = await db.select({ id: orgUnit.id }).from(orgUnit).orderBy(asc(orgUnit.sort), asc(orgUnit.id));
      await move(list, a.id, a.dir, (id, sort) => db.update(orgUnit).set({ sort }).where(eq(orgUnit.id, id)));
      return {};
    }
    case "unit.delete": {
      const [u] = await db.select().from(orgUnit).where(eq(orgUnit.id, a.id)).limit(1);
      if (!u) throw new ServiceError("Diese OE gibt es nicht.", 404);
      const members = await db.select({ id: member.id }).from(member).where(and(eq(member.orgUnitId, a.id), isNull(member.dischargedOn)));
      const blocker = orgUnitDeleteBlocker({ kind: u.kind, memberCount: members.length });
      if (blocker) throw new ServiceError(blocker, 409);
      await db.transaction(async (tx) => {
        await dropRoleMappingsOf(tx, { orgUnitIds: [a.id], postIds: u.leadPostId ? [u.leadPostId] : [] });
        await tx.delete(orgUnit).where(eq(orgUnit.id, a.id));
        if (u.leadPostId) {
          await dropGrantsOf(tx, { postIds: [u.leadPostId] });
          await tx.delete(post).where(eq(post.id, u.leadPostId));
          await tx.insert(grantLog).values({ actorId: actor.id, text: `OE \u201E${u.name}\u201C gel\xF6scht, Dienstposten ${oeLeadPostName(u.name)} samt Rechten entfernt`, data: { unit: a.id } });
        }
      });
      return {};
    }
    /* ---------------------------------------------------------- Dienstposten (AD-20) */
    case "post.create": {
      const name = nonEmpty(a.name, "Der Name");
      const [dupe] = await db.select({ id: post.id }).from(post).where(eq(post.name, name)).limit(1);
      if (dupe) throw new ServiceError(`Den Dienstposten \u201E${name}\u201C gibt es schon.`, 409);
      const [res] = await db.insert(post).values({ name, sort: await nextSort(db, post) });
      return { id: res.insertId };
    }
    case "post.update": {
      const [p] = await db.select({ id: post.id, name: post.name }).from(post).where(eq(post.id, a.id)).limit(1);
      if (!p) throw new ServiceError("Diesen Dienstposten gibt es nicht.", 404);
      const name = nonEmpty(a.name, "Der Name");
      if (name !== p.name) {
        const [dupe] = await db.select({ id: post.id }).from(post).where(eq(post.name, name)).limit(1);
        if (dupe) throw new ServiceError(`Den Dienstposten \u201E${name}\u201C gibt es schon.`, 409);
      }
      let departmentId = a.departmentId;
      if (a.sectionId) {
        const [sec] = await db.select({ departmentId: orgSection.departmentId }).from(orgSection).where(eq(orgSection.id, a.sectionId)).limit(1);
        if (!sec) throw new ServiceError("Diese Einheit gibt es nicht.");
        departmentId = sec.departmentId;
      }
      await db.transaction(async (tx) => {
        await tx.update(post).set({ name, minRankId: a.minRankId }).where(eq(post.id, a.id));
        await tx.delete(postCareer).where(eq(postCareer.postId, a.id));
        if (a.careerIds.length) await tx.insert(postCareer).values([...new Set(a.careerIds)].map((careerId) => ({ postId: a.id, careerId })));
        const [slot] = await tx.select({ id: orgPostSlot.id }).from(orgPostSlot).where(eq(orgPostSlot.postId, a.id)).limit(1);
        const values = { departmentId, sectionId: a.sectionId, title: a.title.trim(), target: Math.max(0, Math.min(99, Math.round(a.target))) };
        if (!departmentId && !a.sectionId) {
          if (slot) await tx.delete(orgPostSlot).where(eq(orgPostSlot.id, slot.id));
        } else if (slot) await tx.update(orgPostSlot).set(values).where(eq(orgPostSlot.id, slot.id));
        else await tx.insert(orgPostSlot).values({ postId: a.id, ...values });
      });
      return {};
    }
    case "post.holders":
      await setHolders(db, actor, a.id, a.memberIds, a.confirm);
      return {};
    case "post.move": {
      const list = await db.select({ id: post.id }).from(post).orderBy(asc(post.sort), asc(post.id));
      await move(list, a.id, a.dir, (id, sort) => db.update(post).set({ sort }).where(eq(post.id, id)));
      return {};
    }
    case "post.delete": {
      const [holders, lead] = await Promise.all([
        db.select({ id: memberPost.memberId }).from(memberPost).where(eq(memberPost.postId, a.id)),
        db.select({ id: orgUnit.id }).from(orgUnit).where(eq(orgUnit.leadPostId, a.id)).limit(1)
      ]);
      const blocker = postDeleteBlocker({ holderCount: holders.length, isOeLead: lead.length > 0 });
      if (blocker) throw new ServiceError(blocker, 409);
      await db.transaction(async (tx) => {
        await dropGrantsOf(tx, { postIds: [a.id] });
        await dropRoleMappingsOf(tx, { postIds: [a.id] });
        await tx.delete(post).where(eq(post.id, a.id));
      });
      return {};
    }
    /* ---------------------------------------------------------- Laufbahnen und Wechselregeln (AD-21, ZR-06) */
    case "career.create": {
      const [res] = await db.insert(career).values({ name: nonEmpty(a.name, "Der Name"), sort: await nextSort(db, career) });
      return { id: res.insertId };
    }
    case "career.update": {
      const [c] = await db.select().from(career).where(eq(career.id, a.id));
      if (!c) throw new ServiceError("Diese Laufbahn gibt es nicht.", 404);
      if (c.name === "Anw\xE4rter" || c.name === "Reservist") throw new ServiceError("Anw\xE4rter und Reservist sind feste Laufbahnen.");
      await db.update(career).set({ name: nonEmpty(a.name, "Der Name") }).where(eq(career.id, a.id));
      return {};
    }
    case "career.move": {
      const list = await db.select({ id: career.id }).from(career).orderBy(asc(career.sort), asc(career.id));
      await move(list, a.id, a.dir, (id, sort) => db.update(career).set({ sort }).where(eq(career.id, id)));
      return {};
    }
    case "career.delete": {
      const [c] = await db.select().from(career).where(eq(career.id, a.id));
      if (!c) throw new ServiceError("Diese Laufbahn gibt es nicht.", 404);
      if (c.name === "Anw\xE4rter" || c.name === "Reservist") throw new ServiceError("Anw\xE4rter und Reservist sind feste Laufbahnen.");
      const [m] = await db.select({ id: member.id }).from(member).where(eq(member.careerId, a.id)).limit(1);
      const [t] = await db.select({ id: rankTrack.id }).from(rankTrack).where(eq(rankTrack.careerId, a.id)).limit(1);
      if (m || t) throw new ServiceError("L\xF6schen geht nur, wenn niemand die Laufbahn hat und keine Rangtabelle an ihr h\xE4ngt.");
      await db.transaction(async (tx) => {
        await dropRoleMappingsOf(tx, { careerIds: [a.id] });
        await tx.delete(career).where(eq(career.id, a.id));
      });
      return {};
    }
    case "career.rule": {
      const v = {
        minRankId: a.minRankId,
        operationHours: a.operationHours,
        operationAreaId: a.operationHours ? a.operationAreaId : null,
        trainingHours: a.trainingHours,
        trainingAreaId: a.trainingHours ? a.trainingAreaId : null,
        serviceDays: a.serviceDays
      };
      const empty = Object.values(v).every((x) => x == null);
      if (empty) await db.delete(careerRule).where(eq(careerRule.careerId, a.id));
      else await db.insert(careerRule).values({ careerId: a.id, ...v }).onDuplicateKeyUpdate({ set: v });
      return {};
    }
    /* ---------------------------------------------------------- Aufnahme-Checkliste (AD-22) */
    case "step.create": {
      const [res] = await db.insert(onboardingStep).values({ text: nonEmpty(a.text, "Der Punkt"), sort: await nextSort(db, onboardingStep) });
      return { id: res.insertId };
    }
    case "step.update":
      await db.update(onboardingStep).set({ text: nonEmpty(a.text, "Der Punkt") }).where(eq(onboardingStep.id, a.id));
      return {};
    case "step.move": {
      const list = await db.select({ id: onboardingStep.id }).from(onboardingStep).orderBy(asc(onboardingStep.sort), asc(onboardingStep.id));
      await move(list, a.id, a.dir, (id, sort) => db.update(onboardingStep).set({ sort }).where(eq(onboardingStep.id, id)));
      return {};
    }
    case "step.delete":
      await db.delete(onboardingStep).where(eq(onboardingStep.id, a.id));
      return {};
    case "takeover.rank":
      await setTakeoverRank(db, actor, a.rankId);
      return {};
  }
}

export { applyOrgAction as a, orgAdminData as o };
//# sourceMappingURL=org-admin.mjs.map
