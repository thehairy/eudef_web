import { kD as calcRuleStates, kE as readCalcRulesStored, kF as CALC_RULE_KEYS, kG as calcRegistry, aj as member, L as auditLog, kH as CALC_RULE_CLEANUP_DAYS, kI as isCalcRuleKey, kJ as activeVersions, kK as calcRulesFor, bU as loadRanks, kL as promotionDiff, kM as UNLOCK_LABELS, kN as accountDiffs, kO as listDiff, kP as totalsDiffs, F as ServiceError, kQ as calcRuleState, V as setting, kR as CALC_RULES_SETTING, kS as accountsOf, kT as promotionInputs, eu as careerReadyMap, kU as pendingTrainingGrants, kV as skilltreeReportsDue, kW as evaluatePromotion, kX as promotionChip, kY as dropCalcRulesCache } from '../nitro/nitro.mjs';
import { z } from 'zod';
import { eq, and, desc, inArray, isNull, asc } from 'drizzle-orm';

async function switchCalcRule(db, actor, key, version, now = /* @__PURE__ */ new Date(), registry = calcRegistry()) {
  const def = registry[key];
  if (!def.versions.some((v) => v.version === version)) throw new ServiceError(`Version ${version} gibt es f\xFCr \u201E${def.title}\u201C nicht.`, 400);
  const stored = await readCalcRulesStored(db);
  const from = calcRuleState(key, def, stored[key], now).active;
  if (from === version) return { changed: false };
  const next = { ...stored, [key]: { version, at: now.toISOString(), by: actor.id } };
  await db.transaction(async (tx) => {
    await tx.insert(setting).values({ key: CALC_RULES_SETTING, value: next, updatedById: actor.id }).onDuplicateKeyUpdate({ set: { value: next, updatedById: actor.id } });
    await tx.insert(auditLog).values({ actorId: actor.id, action: "calcRule.switch", entity: "calc-rule", entityId: key, data: { from, to: version } });
  });
  dropCalcRulesCache();
  return { changed: true };
}
const r2 = (n) => Math.round(n * 100) / 100;
async function compareCalcRule(db, key, now = /* @__PURE__ */ new Date(), registry = calcRegistry()) {
  const states = calcRuleStates(await readCalcRulesStored(db), now, registry);
  const st = states[key];
  if (!st.compare) return null;
  const base = activeVersions(states);
  const A = calcRulesFor(base, registry);
  const B = calcRulesFor({ ...base, [key]: st.compare }, registry);
  const [people, ranks] = await Promise.all([
    db.select({ id: member.id, callsign: member.callsign, rankId: member.rankId }).from(member).where(and(eq(member.kind, "person"), isNull(member.dischargedOn))).orderBy(asc(member.callsign)),
    loadRanks(db)
  ]);
  const ids = people.map((p) => p.id);
  const side = async (C) => {
    const [acc, promo, careers, grants, reports] = await Promise.all([
      accountsOf(db, ids, C),
      promotionInputs(db, ids, now, ranks, C),
      careerReadyMap(db, ids, now, C),
      key === "hours" ? pendingTrainingGrants(db, { memberIds: ids, calc: C }) : null,
      key === "hours" ? skilltreeReportsDue(db, C) : []
    ]);
    const info = new Map(ids.map((id) => {
      const i = promo.inputs.get(id);
      return [id, i ? evaluatePromotion(i, promo.avg, now, promo.labels, C.promotion) : null];
    }));
    return { acc, info, careers, grants, reports };
  };
  const [a, b] = await Promise.all([side(A), side(B)]);
  const master = a.acc.master;
  const area = (id) => master.areas.find((x) => x.id === id);
  const grantKey = (g) => `${g.roleId}:${g.level}`;
  const rows = people.map((p) => {
    var _a, _b, _c, _d, _e, _f, _g, _h, _i, _j, _k, _l, _m, _n, _o;
    const ta = a.acc.totals.get(p.id);
    const tb = b.acc.totals.get(p.id);
    const pa = (_a = a.info.get(p.id)) != null ? _a : null;
    const pb = (_b = b.info.get(p.id)) != null ? _b : null;
    const pd = promotionDiff(pa, pb);
    const ca = ((_c = a.careers.get(p.id)) != null ? _c : []).map((c) => c.name);
    const cb = ((_d = b.careers.get(p.id)) != null ? _d : []).map((c) => c.name);
    const have = new Set(((_f = (_e = a.grants) == null ? void 0 : _e.pending.get(p.id)) != null ? _f : []).map(grantKey));
    const grants = ((_h = (_g = b.grants) == null ? void 0 : _g.pending.get(p.id)) != null ? _h : []).filter((g) => !have.has(grantKey(g))).map((g) => `${b.grants.master.roleName(g.roleId)}: ${UNLOCK_LABELS[g.level]}`);
    const sentA = new Set(a.reports.filter((r) => r.memberId === p.id).map((r) => r.reportId));
    const reports = b.reports.filter((r) => r.memberId === p.id && !sentA.has(r.reportId)).map((r) => r.name);
    const areas = accountDiffs(a.acc.accounts.get(p.id), b.acc.accounts.get(p.id)).map((d) => {
      var _a2, _b2, _c2;
      const x = area(d.areaId);
      return { code: (_a2 = x == null ? void 0 : x.code) != null ? _a2 : "?", name: (_b2 = x == null ? void 0 : x.name) != null ? _b2 : "Unbekannter Bereich", color: (_c2 = x == null ? void 0 : x.color) != null ? _c2 : "#9AA3B2", field: d.field, a: r2(d.a), b: r2(d.b) };
    });
    const careers = listDiff(ca, cb);
    const totals = totalsDiffs(ta, tb);
    const chip = (i) => i ? promotionChip(i) : "\u2014";
    return {
      id: p.id,
      callsign: p.callsign,
      rank: p.rankId ? (_j = (_i = ranks.byId.get(p.rankId)) == null ? void 0 : _i.abbr) != null ? _j : "" : "",
      changed: !!(areas.length || totals.length || pd || careers.onlyA.length || careers.onlyB.length || grants.length || reports.length),
      operation: { a: (_k = ta == null ? void 0 : ta.operation) != null ? _k : 0, b: (_l = tb == null ? void 0 : tb.operation) != null ? _l : 0 },
      training: { a: (_m = ta == null ? void 0 : ta.training) != null ? _m : 0, b: (_n = tb == null ? void 0 : tb.training) != null ? _n : 0 },
      promotion: { a: chip(pa), b: chip(pb), changed: !!(pd == null ? void 0 : pd.status) },
      areas,
      reqs: (_o = pd == null ? void 0 : pd.reqs) != null ? _o : [],
      careers,
      grants,
      reports
    };
  });
  return {
    key,
    a: st.active,
    b: st.compare,
    members: rows.length,
    changed: rows.filter((r) => r.changed).length,
    consequences: {
      promotion: rows.filter((r) => r.promotion.changed).length,
      grants: rows.reduce((n, r) => n + r.grants.length, 0),
      reports: rows.reduce((n, r) => n + r.reports.length, 0),
      careers: rows.filter((r) => r.careers.onlyB.length).length
    },
    rows
  };
}
const HISTORY = 12;
const CalcRuleSwitch = z.object({
  key: z.string().refine(isCalcRuleKey, "Unbekannte Rechenregel"),
  version: z.string().trim().min(1).max(16)
});
async function loadCalcRulesPage(db, now = /* @__PURE__ */ new Date(), registry = calcRegistry()) {
  const states = calcRuleStates(await readCalcRulesStored(db), now, registry);
  const [history, people, comparisons] = await Promise.all([
    db.select({ at: auditLog.at, entityId: auditLog.entityId, data: auditLog.data, by: member.callsign }).from(auditLog).leftJoin(member, eq(member.id, auditLog.actorId)).where(and(eq(auditLog.entity, "calc-rule"), eq(auditLog.action, "calcRule.switch"))).orderBy(desc(auditLog.at), desc(auditLog.id)).limit(HISTORY),
    db.select({ id: member.id, callsign: member.callsign }).from(member).where(inArray(member.id, CALC_RULE_KEYS.map((k) => states[k].by).filter((x) => x != null).concat(0))),
    Promise.all(CALC_RULE_KEYS.map((k) => compareCalcRule(db, k, now, registry)))
  ]);
  return {
    rules: CALC_RULE_KEYS.map((key, i) => {
      var _a, _b, _c;
      const def = registry[key];
      const st = states[key];
      return {
        key,
        title: def.title,
        description: def.description,
        stable: def.stable,
        versions: def.versions.map((v) => {
          var _a2;
          return { version: v.version, title: v.title, description: v.description, pr: (_a2 = v.pr) != null ? _a2 : null };
        }),
        state: { ...st, byName: st.by != null ? (_b = (_a = people.find((p) => p.id === st.by)) == null ? void 0 : _a.callsign) != null ? _b : "Gel\xF6schtes Mitglied" : null },
        comparison: (_c = comparisons[i]) != null ? _c : null
      };
    }),
    history: history.map((h) => {
      var _a, _b, _c, _d, _e;
      const d = (_a = h.data) != null ? _a : {};
      const key = (_b = h.entityId) != null ? _b : "";
      return { at: h.at.toISOString(), by: (_c = h.by) != null ? _c : "Gel\xF6schtes Mitglied", key, title: isCalcRuleKey(key) ? registry[key].title : key, from: (_d = d.from) != null ? _d : "?", to: (_e = d.to) != null ? _e : "?" };
    }),
    cleanupDays: CALC_RULE_CLEANUP_DAYS
  };
}
async function loadCalcRulesSummary(db, now = /* @__PURE__ */ new Date(), registry = calcRegistry()) {
  const states = calcRuleStates(await readCalcRulesStored(db), now, registry);
  const compared = await Promise.all(CALC_RULE_KEYS.map((k) => states[k].compare ? compareCalcRule(db, k, now, registry) : null));
  return {
    rules: CALC_RULE_KEYS.map((key, i) => {
      var _a, _b;
      return {
        key,
        title: registry[key].title,
        mode: states[key].mode,
        active: states[key].active,
        compare: states[key].compare,
        cleanup: states[key].cleanup,
        missing: states[key].missing,
        changed: (_b = (_a = compared[i]) == null ? void 0 : _a.changed) != null ? _b : 0
      };
    })
  };
}

export { CalcRuleSwitch as C, loadCalcRulesPage as a, loadCalcRulesSummary as l, switchCalcRule as s };
//# sourceMappingURL=calc-rules-page.mjs.map
