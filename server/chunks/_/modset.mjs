import { S as ServiceError } from './member-admin.mjs';
import { eq, asc } from 'drizzle-orm';
import { m as member, aJ as modset, aK as modsetItem, aL as modsetGroup, aM as modsetOption, k as grantLog, g as auditLog } from './db.mjs';
import { j as berlinDate } from './auth.mjs';

async function loadStoredModset(db) {
  var _a;
  const [head] = await db.select({ m: modset, by: member.callsign }).from(modset).leftJoin(member, eq(member.id, modset.updatedById)).orderBy(asc(modset.id)).limit(1);
  if (!head) return null;
  const items = await db.select().from(modsetItem).orderBy(asc(modsetItem.sort), asc(modsetItem.id));
  const groups = await db.select().from(modsetGroup).orderBy(asc(modsetGroup.sort), asc(modsetGroup.id));
  const options = await db.select().from(modsetOption).orderBy(asc(modsetOption.sort), asc(modsetOption.id));
  return {
    version: head.m.version,
    coreName: head.m.coreName,
    additionalName: head.m.additionalName,
    core: items.filter((i) => i.kind === "core").map((i) => {
      var _a2;
      return { name: i.name, workshopId: (_a2 = i.workshopId) != null ? _a2 : "" };
    }),
    dlcs: items.filter((i) => i.kind === "dlc").map((i) => {
      var _a2, _b, _c;
      return { name: i.name, appId: (_a2 = i.steamAppId) != null ? _a2 : "", compatId: (_b = i.workshopId) != null ? _b : "", compatName: (_c = i.compatName) != null ? _c : "" };
    }),
    groups: groups.map((g) => ({
      name: g.name,
      exactlyOne: g.exactlyOne,
      options: options.filter((o) => o.groupId === g.id).map((o) => {
        var _a2, _b, _c;
        return {
          name: o.name,
          workshopId: (_a2 = o.workshopId) != null ? _a2 : "",
          description: (_b = o.description) != null ? _b : "",
          deps: ((_c = o.dependencies) != null ? _c : []).map((d) => ({ name: d.name, workshopId: d.workshopId }))
        };
      })
    })),
    updatedOn: head.m.updatedOn,
    updatedById: head.m.updatedById,
    updatedBy: (_a = head.by) != null ? _a : null
  };
}
async function saveStoredModset(tx, m, meta) {
  await tx.delete(modsetOption);
  await tx.delete(modsetGroup);
  await tx.delete(modsetItem);
  await tx.delete(modset);
  await tx.insert(modset).values({ version: m.version, coreName: m.coreName, additionalName: m.additionalName, updatedOn: meta.updatedOn, updatedById: meta.updatedById });
  const items = [
    ...m.core.map((c, i) => ({ kind: "core", name: c.name, workshopId: c.workshopId, sort: i })),
    ...m.dlcs.map((d, i) => ({ kind: "dlc", name: d.name, steamAppId: d.appId, workshopId: d.compatId || null, compatName: d.compatName || null, sort: i }))
  ];
  if (items.length) await tx.insert(modsetItem).values(items);
  for (const [gi, g] of m.groups.entries()) {
    const [res] = await tx.insert(modsetGroup).values({ name: g.name, exactlyOne: g.exactlyOne, sort: gi });
    if (g.options.length) {
      await tx.insert(modsetOption).values(g.options.map((o, oi) => ({
        groupId: res.insertId,
        name: o.name,
        workshopId: o.workshopId || null,
        description: o.description || null,
        dependencies: o.deps.map((x) => ({ name: x.name, workshopId: x.workshopId })),
        sort: oi
      })));
    }
  }
}

function compatNameFor(dlcName) {
  return `Arma 3 Creator DLC: ${dlcName} - Compatibility Data for Non-Owners`;
}
const SEMVER_LABEL = { major: "Major", minor: "Minor", patch: "Hotfix" };
function semverPlan(old, next) {
  const seq = (x) => [...x.dlcs.filter((d) => d.compatId).map((d) => d.compatId), ...x.core.filter((c) => c.workshopId).map((c) => c.workshopId)];
  const mods = (x) => {
    const out = /* @__PURE__ */ new Map();
    for (const c of x.core) if (c.workshopId) out.set(c.workshopId, c.name);
    for (const d of x.dlcs) if (d.compatId) out.set(d.compatId, d.compatName || d.name);
    return out;
  };
  const a = mods(old);
  const b = mods(next);
  let added = 0;
  let removed = 0;
  let renamed = 0;
  for (const [id, n] of b) {
    if (!a.has(id)) added++;
    else if (a.get(id) !== n) renamed++;
  }
  for (const id of a.keys()) if (!b.has(id)) removed++;
  const sa = seq(old).filter((id) => b.has(id));
  const sb = seq(next).filter((id) => a.has(id));
  const moved = sa.join(",") !== sb.join(",");
  const kind = removed ? "major" : added ? "minor" : renamed || moved ? "patch" : "";
  const m = /^(v?)(\d+)\.(\d+)\.(\d+)$/.exec((old.version || "").trim());
  let version = old.version;
  if (m && kind) {
    let [M, N, P] = [Number(m[2]), Number(m[3]), Number(m[4])];
    if (kind === "major") [M, N, P] = [M + 1, 0, 0];
    else if (kind === "minor") [N, P] = [N + 1, 0];
    else P++;
    version = `${m[1]}${M}.${N}.${P}`;
  }
  const why = [removed ? `${removed} entfernt` : "", added ? `${added} neu` : "", renamed ? `${renamed} umbenannt` : "", moved ? "Reihenfolge ge\xE4ndert" : ""].filter(Boolean).join(", ");
  return { kind, next: version, why, ok: !!m || !kind };
}
function nextModsetVersion(old, next) {
  const plan = semverPlan(old, next);
  const manual = next.version.trim() !== old.version;
  if (manual) return { version: next.version.trim(), manual, plan };
  if (plan.kind && !plan.ok) return null;
  return { version: plan.next, manual, plan };
}
const DIGITS = /^\d+$/;
function modsetIssues(m) {
  const bad = [];
  if (!m.version.trim()) bad.push("Version");
  if (!m.coreName.trim()) bad.push("Name ohne optionale Mods");
  if (!m.additionalName.trim()) bad.push("Name mit optionalen Mods");
  for (const c of m.core) if (!c.name.trim() || !DIGITS.test(c.workshopId)) bad.push(`Kern-Mod \u201E${c.name || "?"}\u201C`);
  for (const d of m.dlcs) if (!d.name.trim() || !DIGITS.test(d.appId) || d.compatId && !DIGITS.test(d.compatId)) bad.push(`DLC \u201E${d.name || "?"}\u201C`);
  for (const g of m.groups) {
    if (!g.name.trim()) bad.push("Gruppe ohne Namen");
    for (const o of g.options) {
      if (!o.name.trim() || o.workshopId && !DIGITS.test(o.workshopId)) bad.push(`Option \u201E${o.name || "?"}\u201C`);
      for (const x of o.deps) if (!x.name.trim() || !DIGITS.test(x.workshopId)) bad.push(`Abh\xE4ngigkeit \u201E${x.name || "?"}\u201C von ${o.name || "?"}`);
    }
  }
  return bad;
}

const EMPTY = { version: "v1.0.0", coreName: "EuDef Core", additionalName: "EuDef Additional", core: [], dlcs: [], groups: [] };
async function loadModset(db) {
  const m = await loadStoredModset(db);
  if (!m) return { ...EMPTY, updatedOn: null, updatedBy: null, exists: false };
  const { updatedById: _id, ...rest } = m;
  return { ...rest, exists: true };
}
function cleanModset(m) {
  const t = (x) => x.trim();
  return {
    version: t(m.version),
    coreName: t(m.coreName),
    additionalName: t(m.additionalName),
    core: m.core.map((c) => ({ name: t(c.name), workshopId: t(c.workshopId) })),
    dlcs: m.dlcs.map((d) => ({ name: t(d.name), appId: t(d.appId), compatId: t(d.compatId), compatName: t(d.compatName) || (t(d.compatId) ? compatNameFor(t(d.name)) : "") })),
    groups: m.groups.map((g) => ({
      name: t(g.name),
      exactlyOne: g.exactlyOne,
      options: g.options.map((o) => ({ name: t(o.name), workshopId: t(o.workshopId), description: t(o.description), deps: o.deps.map((x) => ({ name: t(x.name), workshopId: t(x.workshopId) })) }))
    }))
  };
}
async function saveModset(db, actor, input, now = /* @__PURE__ */ new Date()) {
  const next = cleanModset(input);
  const bad = modsetIssues(next);
  if (bad.length) throw new ServiceError(`Bitte pr\xFCfen: ${bad.slice(0, 4).join(", ")}${bad.length > 4 ? " \u2026" : ""} \u2013 Name und Workshop-/App-ID (nur Ziffern) n\xF6tig.`);
  return db.transaction(async (tx) => {
    const old = await loadModset(tx);
    if (old.exists && old.version !== input.baseVersion.trim()) {
      throw new ServiceError(`Das Modset wurde inzwischen ge\xE4ndert (jetzt ${old.version}). Bitte neu laden und die \xC4nderungen erneut eintragen.`, 409);
    }
    const v = nextModsetVersion(old, { ...next, version: next.version === input.baseVersion.trim() ? old.version : next.version });
    if (!v) throw new ServiceError(`Die Version \u201E${old.version}\u201C ist keine SemVer-Version. Bitte von Hand setzen (z. B. v2.1.0).`);
    const saved = { ...next, version: v.version };
    await saveStoredModset(tx, saved, { updatedOn: berlinDate(now), updatedById: actor.id });
    const optional = saved.groups.reduce((a, g) => a + g.options.length, 0);
    const reason = v.manual ? " (von Hand)" : v.plan.kind ? ` (${SEMVER_LABEL[v.plan.kind]}: ${v.plan.why})` : "";
    const text = `Modset aktualisiert: ${old.version}${old.version !== saved.version ? ` \u2192 ${saved.version}` : ""}${reason} \xB7 ${saved.core.length} Kern-Mods, ${optional} optionale`;
    await tx.insert(grantLog).values({ actorId: actor.id, text: text.slice(0, 512), data: { modset: saved.version, from: old.version } });
    await tx.insert(auditLog).values({ actorId: actor.id, action: "modset.save", entity: "modset", entityId: null, data: { from: old.version, to: saved.version, kind: v.manual ? "manual" : v.plan.kind } });
    return { version: saved.version, from: old.version };
  });
}

export { loadModset as l, saveModset as s };
//# sourceMappingURL=modset.mjs.map
