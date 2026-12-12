import { dY as loadModsetVersion, dZ as normalizeModsetContent, d_ as loadStoredModset, d$ as listModsetVersions, aU as mission, e0 as modsetIssues, F as ServiceError, e1 as nextModsetVersion, e2 as saveStoredModset, dB as berlinDate, e3 as SEMVER_LABEL, e4 as grantLog, L as auditLog, e5 as modsetVersion, e6 as compatNameFor } from '../nitro/nitro.mjs';
import { i as invalidateFeaturedMods } from './workshop.mjs';
import { count, eq } from 'drizzle-orm';

const EMPTY = { version: "v1.0.0", coreName: "EuDef Core", additionalName: "EuDef Additional", core: [], dlcs: [], groups: [] };
async function loadModset(db) {
  const m = await loadStoredModset(db);
  if (!m) return { ...EMPTY, updatedOn: null, updatedBy: null, exists: false };
  const { updatedById: _id, ...rest } = m;
  return { ...rest, exists: true };
}
async function modsetVersions(db) {
  var _a, _b;
  const [cur, list, uses] = await Promise.all([
    loadStoredModset(db),
    listModsetVersions(db),
    db.select({ v: mission.modsetVersion, n: count() }).from(mission).groupBy(mission.modsetVersion)
  ]);
  const used = new Map(uses.map((u) => [u.v, Number(u.n)]));
  const out = cur ? [{ version: cur.version, savedOn: cur.updatedOn, savedBy: cur.updatedBy, current: true, missions: (_a = used.get(cur.version)) != null ? _a : 0 }] : [];
  for (const v of list) if (v.version !== (cur == null ? void 0 : cur.version)) out.push({ ...v, current: false, missions: (_b = used.get(v.version)) != null ? _b : 0 });
  return out;
}
async function loadModsetAt(db, version) {
  const cur = await loadModset(db);
  if (!version || version === cur.version) return cur;
  const v = await loadModsetVersion(db, version);
  if (!v) return null;
  return { ...normalizeModsetContent(v.content), version: v.version, updatedOn: v.savedOn, updatedBy: v.savedBy, exists: true };
}
async function deleteModsetVersion(db, actor, version) {
  return db.transaction(async (tx) => {
    var _a;
    const cur = await loadStoredModset(tx);
    if ((cur == null ? void 0 : cur.version) === version) throw new ServiceError("Die aktuelle Version l\xE4sst sich nicht l\xF6schen.", 409);
    const [uses] = await tx.select({ n: count() }).from(mission).where(eq(mission.modsetVersion, version));
    const n = Number((_a = uses == null ? void 0 : uses.n) != null ? _a : 0);
    if (n) throw new ServiceError(`${version} ist bei ${n} ${n === 1 ? "Mission" : "Missionen"} eingetragen und bleibt deshalb.`, 409);
    const res = await tx.delete(modsetVersion).where(eq(modsetVersion.version, version));
    if (!res[0].affectedRows) throw new ServiceError("Version nicht gefunden.", 404);
    await tx.insert(auditLog).values({ actorId: actor.id, action: "modset.version.delete", entity: "modset", entityId: null, data: { version } });
  });
}
function cleanModset(m) {
  const t = (x) => x.trim();
  return {
    version: t(m.version),
    coreName: t(m.coreName),
    additionalName: t(m.additionalName),
    core: m.core.map((c) => ({ name: t(c.name), workshopId: t(c.workshopId), featured: !!c.featured })),
    dlcs: m.dlcs.map((d) => ({ name: t(d.name), appId: t(d.appId), compatId: t(d.compatId), compatName: t(d.compatName) || (t(d.compatId) ? compatNameFor(t(d.name)) : "") })),
    groups: m.groups.map((g) => ({
      name: t(g.name),
      exactlyOne: g.exactlyOne,
      options: g.options.map((o) => ({ name: t(o.name), workshopId: t(o.workshopId), description: t(o.description), warning: t(o.warning), defaultOn: o.defaultOn, featured: !!o.featured, deps: o.deps.map((x) => ({ name: t(x.name), workshopId: t(x.workshopId) })) }))
    }))
  };
}
async function saveModset(db, actor, input, now = /* @__PURE__ */ new Date()) {
  const next = cleanModset(input);
  const bad = modsetIssues(next);
  if (bad.length) throw new ServiceError(`Bitte pr\xFCfen: ${bad.slice(0, 4).join(", ")}${bad.length > 4 ? " \u2026" : ""} \u2013 Name und Workshop-/App-ID (nur Ziffern) n\xF6tig.`);
  const result = await db.transaction(async (tx) => {
    const old = await loadModset(tx);
    if (old.exists && old.version !== input.baseVersion.trim()) {
      throw new ServiceError(`Das Modset wurde inzwischen ge\xE4ndert (jetzt ${old.version}). Bitte neu laden und die \xC4nderungen erneut eintragen.`, 409);
    }
    const v = nextModsetVersion(old, { ...next, version: next.version === input.baseVersion.trim() ? old.version : next.version });
    if (!v) throw new ServiceError(`Die Version \u201E${old.version}\u201C ist keine SemVer-Version. Bitte von Hand setzen (z. B. v2.1.0).`);
    const saved = { ...next, version: v.version };
    if (saved.version !== old.version && await loadModsetVersion(tx, saved.version)) {
      throw new ServiceError(`Die Version ${saved.version} gibt es schon im Archiv. Bitte eine neue Versionsnummer setzen.`, 409);
    }
    await saveStoredModset(tx, saved, { updatedOn: berlinDate(now), updatedById: actor.id });
    const optional = saved.groups.reduce((a, g) => a + g.options.length, 0);
    const reason = v.manual ? " (von Hand)" : v.plan.kind ? ` (${SEMVER_LABEL[v.plan.kind]}: ${v.plan.why})` : "";
    const text = `Modset aktualisiert: ${old.version}${old.version !== saved.version ? ` \u2192 ${saved.version}` : ""}${reason} \xB7 ${saved.core.length} Kern-Mods, ${optional} optionale`;
    await tx.insert(grantLog).values({ actorId: actor.id, text: text.slice(0, 512), data: { modset: saved.version, from: old.version } });
    await tx.insert(auditLog).values({ actorId: actor.id, action: "modset.save", entity: "modset", entityId: null, data: { from: old.version, to: saved.version, kind: v.manual ? "manual" : v.plan.kind } });
    return { version: saved.version, from: old.version };
  });
  invalidateFeaturedMods();
  return result;
}

export { deleteModsetVersion as d, loadModsetAt as l, modsetVersions as m, saveModset as s };
//# sourceMappingURL=modset.mjs.map
