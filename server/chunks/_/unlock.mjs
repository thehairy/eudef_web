const RANK = { "X": 3, "1": 2, "2": 1, "-": 0, "N": -1 };
function unlockRank(code) {
  var _a;
  return (_a = RANK[code]) != null ? _a : 0;
}
const ORDER = ["X", "1", "2"];
function levelsAtLeast(min) {
  return ORDER.filter((c) => unlockRank(c) >= unlockRank(min));
}
function parseLevels(value) {
  return value.split(",").map((x) => x.trim()).filter((x) => x in RANK);
}
function formatLevels(levels) {
  return [...new Set(levels)].sort((a, b) => unlockRank(b) - unlockRank(a)).join(",");
}
const UNLOCK_LABELS = {
  "X": "Freigeschaltet",
  "1": "Fest ab 1st UP",
  "2": "Fest ab 2nd UP",
  "N": "Verboten",
  "-": "Nicht freigeschaltet"
};
const UNLOCK_SHORT = {
  "X": "frei",
  "1": "1st UP",
  "2": "2nd UP",
  "N": "verboten",
  "-": "keine Freigabe"
};
function rawUnlock(ctx, roleId) {
  const own = ctx.own.get(roleId);
  if (own) return own;
  return ctx.baseRoleIds.has(roleId) ? "X" : "-";
}
function deriveUnlock(ctx, roleId, seen = /* @__PURE__ */ new Set()) {
  let code = rawUnlock(ctx, roleId);
  if (code === "N") return { code, rule: null };
  let rule = null;
  const next = new Set(seen).add(roleId);
  for (const r of ctx.rules) {
    if (!r.thenRoleIds.includes(roleId) || next.has(r.ifRoleId)) continue;
    const cond = deriveUnlock(ctx, r.ifRoleId, next).code;
    if (r.ifLevels.includes(cond) && unlockRank(r.thenLevel) > unlockRank(code)) {
      code = r.thenLevel;
      rule = r;
    }
  }
  if (ctx.adjust) {
    const adj = ctx.adjust(roleId, code);
    if (adj !== code) return { code: adj, rule: null };
  }
  return { code, rule };
}
function unlockRuleText(r, roleName) {
  return `Wenn ${roleName(r.ifRoleId)} ${conditionText(r.ifLevels)}, dann ${r.thenRoleIds.map(roleName).join(", ")} mindestens ${UNLOCK_LABELS[r.thenLevel]}`;
}
function conditionText(levels) {
  const set = formatLevels(levels);
  const min = ORDER.find((c) => formatLevels(levelsAtLeast(c)) === set);
  if (min) return `mindestens ${UNLOCK_LABELS[min]}`;
  const any = levels.includes("N") && ORDER.every((c) => levels.includes(c));
  if (any) return "irgendeinen Eintrag (auch Verboten)";
  return levels.map((c) => UNLOCK_LABELS[c]).join(" oder ");
}

export { UNLOCK_SHORT as U, UNLOCK_LABELS as a, deriveUnlock as d, formatLevels as f, parseLevels as p, unlockRuleText as u };
//# sourceMappingURL=unlock.mjs.map
