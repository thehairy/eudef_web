import { S as ServiceError } from './member-admin.mjs';
import { l as loadRanks, c as loadPeople, d as compareByRank, s as superuserRemoveBlocker } from './people.mjs';
import { m as effectivePermissions, n as isPermissionKey, P as PERMISSIONS } from './auth.mjs';
import { c as career, p as post, m as member, k as grantLog, l as permission, n as permissionGrant } from './db.mjs';
import { asc, eq, desc, and, isNull, inArray } from 'drizzle-orm';

async function ensurePermissionCatalog(db) {
  const rows = await db.select({ key: permission.key }).from(permission);
  const have = new Set(rows.map((r) => r.key));
  for (const [sort, p] of PERMISSIONS.entries()) {
    if (have.has(p.key)) continue;
    await db.insert(permission).values({ key: p.key, name: p.name, area: p.area, description: "description" in p ? p.description : null, sort }).onDuplicateKeyUpdate({ set: { name: p.name } });
  }
}
async function permissionRows(db) {
  await ensurePermissionCatalog(db);
  const rows = await db.select({ key: permission.key, name: permission.name, area: permission.area, description: permission.description }).from(permission).orderBy(asc(permission.sort), asc(permission.id));
  return rows.filter((r) => isPermissionKey(r.key)).map((r) => {
    var _a;
    return { ...r, description: (_a = r.description) != null ? _a : "" };
  });
}
async function grantRows(db) {
  return db.select({
    key: permission.key,
    careerId: permissionGrant.careerId,
    postId: permissionGrant.postId,
    memberId: permissionGrant.memberId
  }).from(permissionGrant).innerJoin(permission, eq(permission.id, permissionGrant.permissionId));
}
function sourceText(src) {
  switch (src.kind) {
    case "superuser":
      return "Superuser";
    case "career":
      return `Laufbahn ${src.name}`;
    case "post":
      return `Dienstposten ${src.name}`;
    case "member":
      return "direkt";
  }
}
async function rightsData(db) {
  var _a, _b, _c, _d;
  const ranks = await loadRanks(db);
  const [permissions, grants, careers, posts, people, log] = await Promise.all([
    permissionRows(db),
    grantRows(db),
    db.select({ id: career.id, name: career.name }).from(career).orderBy(asc(career.sort)),
    db.select({ id: post.id, name: post.name }).from(post).orderBy(asc(post.sort), asc(post.id)),
    loadPeople(db, { ranks }),
    db.select({ id: grantLog.id, at: grantLog.at, text: grantLog.text, actor: member.callsign }).from(grantLog).leftJoin(member, eq(member.id, grantLog.actorId)).orderBy(desc(grantLog.at), desc(grantLog.id)).limit(200)
  ]);
  const careerName = new Map(careers.map((c) => [c.id, c.name]));
  const postName = new Map(posts.map((p) => [p.id, p.name]));
  const byCareer = {};
  const byPost = {};
  for (const g of grants) {
    if (g.careerId) ((_b = byCareer[_a = careerName.get(g.careerId)]) != null ? _b : byCareer[_a] = []).push(g.key);
    else if (g.postId) ((_d = byPost[_c = postName.get(g.postId)]) != null ? _d : byPost[_c] = []).push(g.key);
  }
  const members = people.filter((p) => !p.dischargedOn).sort(compareByRank).map((p) => {
    const direct = grants.filter((g) => g.memberId === p.id).map((g) => g.key);
    const effective = effectivePermissions({ isSuperuser: p.isSuperuser, career: p.career, posts: p.posts }, { byCareer, byPost, direct });
    return {
      id: p.id,
      callsign: p.callsign,
      career: p.career,
      posts: p.posts,
      isSuperuser: p.isSuperuser,
      direct,
      effective: Object.fromEntries([...effective].map(([k, src]) => [k, src.map(sourceText)]))
    };
  });
  return {
    permissions,
    careers: careers.map((c) => {
      var _a2;
      return { ...c, keys: (_a2 = byCareer[c.name]) != null ? _a2 : [] };
    }),
    posts: posts.map((p) => {
      var _a2;
      return { ...p, keys: (_a2 = byPost[p.name]) != null ? _a2 : [] };
    }),
    members,
    superusers: members.filter((m) => m.isSuperuser).map((m) => ({ id: m.id, callsign: m.callsign })),
    /** Übersicht: je Funktion, wer sie hat und worüber */
    overview: permissions.map((p) => ({
      key: p.key,
      holders: members.filter((m) => m.effective[p.key]).map((m) => ({ id: m.id, callsign: m.callsign, via: m.effective[p.key] }))
    })),
    log
  };
}
const PERMISSION_NAME_MAX = 128;
const PERMISSION_DESCRIPTION_MAX = 2e3;
async function setPermissionText(db, actor, input) {
  var _a;
  if (!isPermissionKey(input.permission)) throw new ServiceError("Unbekannte Funktion.");
  const name = input.name.trim();
  const description = input.description.trim();
  if (!name) throw new ServiceError("Die Bezeichnung darf nicht leer sein.");
  if (name.length > PERMISSION_NAME_MAX) throw new ServiceError(`Die Bezeichnung darf h\xF6chstens ${PERMISSION_NAME_MAX} Zeichen haben.`);
  if (description.length > PERMISSION_DESCRIPTION_MAX) throw new ServiceError(`Die Beschreibung darf h\xF6chstens ${PERMISSION_DESCRIPTION_MAX} Zeichen haben.`);
  await ensurePermissionCatalog(db);
  const [perm] = await db.select({ id: permission.id, name: permission.name, description: permission.description }).from(permission).where(eq(permission.key, input.permission)).limit(1);
  if (!perm) throw new ServiceError("Die Funktion fehlt in der Datenbank. Bitte den Import einmal laufen lassen.", 500);
  const changed = [];
  if (name !== perm.name) changed.push(`Bezeichnung \u201E${perm.name}\u201C \u2192 \u201E${name}\u201C`);
  if (description !== ((_a = perm.description) != null ? _a : "")) changed.push("Beschreibung ge\xE4ndert");
  if (!changed.length) return;
  await db.transaction(async (tx) => {
    await tx.update(permission).set({ name, description: description || null }).where(eq(permission.id, perm.id));
    await tx.insert(grantLog).values({
      actorId: actor.id,
      text: `Funktion ${name}: ${changed.join(", ")}`.slice(0, 512),
      data: { permission: input.permission, before: { name: perm.name, description: perm.description }, after: { name, description: description || null } }
    });
  });
}
async function setGrant(db, actor, input) {
  if (!isPermissionKey(input.permission)) throw new ServiceError("Unbekannte Funktion.");
  await ensurePermissionCatalog(db);
  const [perm] = await db.select({ id: permission.id, name: permission.name }).from(permission).where(eq(permission.key, input.permission)).limit(1);
  if (!perm) throw new ServiceError("Die Funktion fehlt in der Datenbank. Bitte den Import einmal laufen lassen.", 500);
  let label;
  let cond;
  let values;
  const t = input.target;
  if ("career" in t) {
    const [c] = await db.select({ name: career.name }).from(career).where(eq(career.id, t.career)).limit(1);
    if (!c) throw new ServiceError("Diese Laufbahn gibt es nicht.", 404);
    label = `Laufbahn ${c.name}`;
    cond = and(eq(permissionGrant.careerId, t.career), isNull(permissionGrant.postId), isNull(permissionGrant.memberId));
    values = { careerId: t.career };
  } else if ("post" in t) {
    const [p] = await db.select({ name: post.name }).from(post).where(eq(post.id, t.post)).limit(1);
    if (!p) throw new ServiceError("Diesen Dienstposten gibt es nicht.", 404);
    label = `Dienstposten ${p.name}`;
    cond = and(eq(permissionGrant.postId, t.post), isNull(permissionGrant.careerId), isNull(permissionGrant.memberId));
    values = { postId: t.post };
  } else {
    const [m] = await db.select({ callsign: member.callsign }).from(member).where(and(eq(member.id, t.member), eq(member.kind, "person"))).limit(1);
    if (!m) throw new ServiceError("Diese Person gibt es nicht.", 404);
    label = m.callsign;
    cond = and(eq(permissionGrant.memberId, t.member), isNull(permissionGrant.careerId), isNull(permissionGrant.postId));
    values = { memberId: t.member };
  }
  await db.transaction(async (tx) => {
    const [existing] = await tx.select({ id: permissionGrant.id }).from(permissionGrant).where(and(eq(permissionGrant.permissionId, perm.id), cond)).limit(1);
    if (input.on === !!existing) return;
    if (input.on) await tx.insert(permissionGrant).values({ permissionId: perm.id, ...values });
    else await tx.delete(permissionGrant).where(eq(permissionGrant.id, existing.id));
    await tx.insert(grantLog).values({
      actorId: actor.id,
      text: `${label}: \u201E${perm.name}\u201C ${input.on ? "vergeben" : "entzogen"}`,
      data: { permission: input.permission, target: t, on: input.on }
    });
  });
}
async function setSuperuser(db, actor, memberId, on) {
  const [m] = await db.select({ callsign: member.callsign, isSuperuser: member.isSuperuser, dischargedOn: member.dischargedOn }).from(member).where(and(eq(member.id, memberId), eq(member.kind, "person"))).limit(1);
  if (!m) throw new ServiceError("Diese Person gibt es nicht.", 404);
  if (on) {
    if (m.isSuperuser) return;
    if (m.dischargedOn) throw new ServiceError("Entlassene k\xF6nnen keine Superuser sein.", 409);
  } else {
    const supers = await db.select({ id: member.id }).from(member).where(and(eq(member.isSuperuser, true), isNull(member.dischargedOn)));
    const blocker = superuserRemoveBlocker({ superusers: supers.map((x) => x.id), target: memberId, actor: actor.id });
    if (blocker) throw new ServiceError(blocker, 409);
  }
  await db.transaction(async (tx) => {
    await tx.update(member).set({ isSuperuser: on }).where(eq(member.id, memberId));
    await tx.insert(grantLog).values({ actorId: actor.id, text: `${m.callsign}: Superuser ${on ? "hinzugef\xFCgt" : "entfernt"}`, data: { superuser: memberId, on } });
  });
}
async function dropGrantsOf(db, target) {
  var _a, _b;
  if ((_a = target.postIds) == null ? void 0 : _a.length) await db.delete(permissionGrant).where(inArray(permissionGrant.postId, target.postIds));
  if ((_b = target.careerIds) == null ? void 0 : _b.length) await db.delete(permissionGrant).where(inArray(permissionGrant.careerId, target.careerIds));
}

export { PERMISSION_DESCRIPTION_MAX as P, setSuperuser as a, setGrant as b, PERMISSION_NAME_MAX as c, dropGrantsOf as d, ensurePermissionCatalog as e, rightsData as r, setPermissionText as s };
//# sourceMappingURL=rights.mjs.map
