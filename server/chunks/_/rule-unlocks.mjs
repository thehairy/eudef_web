import { gA as milestone, b2 as loadMaster, gG as UNLOCK_LABELS, gH as unlockConditionText, sU as announcePersonnel, gF as unlockRank, am as member, gy as unlock, gE as deriveUnlock } from '../nitro/nitro.mjs';
import { and, eq, isNull, inArray } from 'drizzle-orm';
import 'unhead/server';
import './vue.mjs';
import 'unhead/legacy';
import 'unhead/plugins';
import 'node:http';
import 'node:https';
import 'node:events';
import 'node:buffer';
import 'node:fs';
import 'node:path';
import 'node:crypto';
import 'drizzle-orm/mysql2';
import 'mysql2/promise';
import 'drizzle-orm/mysql-core';
import 'node:fs/promises';
import 'zod';
import 'web-push';
import 'node:tls';
import 'node:net';
import 'node:dgram';
import 'node:url';
import '@iconify/utils';
import 'consola';

async function unlockSnapshot(db, memberIds, master) {
  const out = /* @__PURE__ */ new Map();
  if (memberIds && !memberIds.length) return out;
  const m = master != null ? master : await loadMaster(db);
  const members = await db.select({ id: member.id, rankId: member.rankId }).from(member).where(and(eq(member.kind, "person"), isNull(member.dischargedOn), memberIds ? inArray(member.id, memberIds) : void 0));
  if (!members.length) return out;
  const rows = await db.select().from(unlock).where(inArray(unlock.memberId, members.map((x) => x.id)));
  const progress = await (await import('../nitro/nitro.mjs').then(function (n) { return n.sX; })).liveRuleProgress(db, m.rules, members.map((x) => x.id));
  const roles = m.roleList.filter((r) => !r.disabled);
  for (const p of members) {
    const ctx = {
      own: new Map(rows.filter((u) => u.memberId === p.id).map((u) => [u.roleId, u.level])),
      baseRoleIds: m.baseRoleIds,
      lockedRoleIds: m.lockedRoleIds,
      rules: m.rules,
      rankId: p.rankId,
      progress: progress == null ? void 0 : progress.get(p.id)
    };
    out.set(p.id, new Map(roles.map((r) => [r.id, deriveUnlock(ctx, r.id)])));
  }
  return out;
}
function ruleGains(before, after, skip) {
  var _a, _b;
  const out = /* @__PURE__ */ new Map();
  for (const [memberId, roles] of after) {
    const prev = before.get(memberId);
    if (!prev) continue;
    for (const [roleId, a] of roles) {
      if (!a.rule || (skip == null ? void 0 : skip(memberId, roleId))) continue;
      if (unlockRank(a.code) <= unlockRank((_b = (_a = prev.get(roleId)) == null ? void 0 : _a.code) != null ? _b : "-")) continue;
      let list = out.get(memberId);
      if (!list) out.set(memberId, list = []);
      list.push({ roleId, code: a.code, rule: a.rule });
    }
  }
  return out;
}
async function ruleLabels(db, m) {
  const milestones = await db.select({ id: milestone.id, name: milestone.name }).from(milestone);
  return {
    role: m.roleName,
    rank: m.rankName,
    area: (id) => {
      var _a, _b;
      return (_b = (_a = m.areas.find((a) => a.id === id)) == null ? void 0 : _a.name) != null ? _b : "Unbekannter Bereich";
    },
    milestone: (id) => {
      var _a, _b;
      return (_b = (_a = milestones.find((x) => x.id === id)) == null ? void 0 : _a.name) != null ? _b : "Unbekannter Meilenstein";
    }
  };
}
async function announceRuleLines(db, lines, von, now = /* @__PURE__ */ new Date()) {
  let n = 0;
  for (const [memberId, list] of lines) {
    if (!list.length) continue;
    const ok = await announcePersonnel(db, "personnel.unlockRule", memberId, {
      freigaben: list.map((l) => `\u2022 ${l.role}: ${l.level}`).join("\n"),
      freigaben_regel: list.map((l) => `\u2022 ${l.role}: ${l.level} (${l.why})`).join("\n"),
      rollen: list.map((l) => l.role).join(", "),
      regeln: [...new Set(list.map((l) => l.why))].join("; "),
      von
    }, now);
    if (ok) n++;
  }
  return n;
}
async function announceRuleGains(db, gains, von, master, now = /* @__PURE__ */ new Date()) {
  if (!gains.size) return 0;
  const m = master != null ? master : await loadMaster(db);
  const labels = await ruleLabels(db, m);
  const lines = new Map([...gains].map(([memberId, list]) => [memberId, list.map((g) => ({
    role: m.roleName(g.roleId),
    level: UNLOCK_LABELS[g.code],
    why: unlockConditionText(g.rule, labels)
  }))]));
  return announceRuleLines(db, lines, von, now);
}
async function withRuleAnnouncements(db, memberIds, von, run, skip) {
  let before = null;
  try {
    before = await unlockSnapshot(db, memberIds);
  } catch (e) {
    console.error("[rule-unlocks] Vorher-Stand", e);
  }
  const result = await run();
  if (before == null ? void 0 : before.size) {
    try {
      const master = await loadMaster(db);
      await announceRuleGains(db, ruleGains(before, await unlockSnapshot(db, memberIds, master), skip), von, master);
    } catch (e) {
      console.error("[rule-unlocks] Ank\xFCndigung", e);
    }
  }
  return result;
}

export { announceRuleGains, announceRuleLines, ruleGains, ruleLabels, unlockSnapshot, withRuleAnnouncements };
//# sourceMappingURL=rule-unlocks.mjs.map
