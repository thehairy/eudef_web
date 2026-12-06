const DELETION_DEADLINE_MONTHS = 1;
const FORMER_MEMBER_RETENTION_MONTHS = 12;
const IP_RETENTION_DAYS = 90;
const FORMER_MEMBER_ALIAS = "Ehemaliges Mitglied";
const deletedAlias = (n) => `Gel\xF6schtes Mitglied #${n}`;
function addMonths(day, n) {
  const [y, m, d] = day.split("-").map(Number);
  const total = y * 12 + (m - 1) + n;
  const ty = Math.floor(total / 12);
  const tm = total - ty * 12;
  const last = new Date(Date.UTC(ty, tm + 1, 0)).getUTCDate();
  return `${String(ty).padStart(4, "0")}-${String(tm + 1).padStart(2, "0")}-${String(Math.min(d, last)).padStart(2, "0")}`;
}
function deletionDueOn(requestedOn) {
  return addMonths(requestedOn, DELETION_DEADLINE_MONTHS);
}
function formerMemberPurgeOn(dischargedOn) {
  return addMonths(dischargedOn, FORMER_MEMBER_RETENTION_MONTHS);
}
function ipCutoff(now) {
  return new Date(now.getTime() - IP_RETENTION_DAYS * 864e5);
}
function escapeRx(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
function nameRegex(name) {
  return new RegExp(`(^|[^\\p{L}\\p{N}_])${escapeRx(name)}(?=$|[^\\p{L}\\p{N}_])`, "gu");
}
function mentionsName(text, name) {
  return !!name && text.includes(name) && nameRegex(name).test(text);
}
function replaceName(text, name, alias) {
  if (!name || !text.includes(name)) return { text, count: 0 };
  let n = 0;
  const out = text.replace(nameRegex(name), (_m, pre) => {
    n++;
    return `${pre}${alias}`;
  });
  return { text: out, count: n };
}
function replaceNameDeep(value, name, alias) {
  let n = 0;
  const walk = (v) => {
    if (typeof v === "string") {
      const r = replaceName(v, name, alias);
      n += r.count;
      return r.text;
    }
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]));
    return v;
  };
  const out = walk(value);
  return { value: out, count: n };
}
function snippetAround(text, name, radius = 40) {
  const rx = nameRegex(name);
  const m = rx.exec(text);
  if (!m) return null;
  const i = m.index + m[1].length;
  const a = Math.max(0, i - radius);
  const b = Math.min(text.length, i + name.length + radius);
  return `${a > 0 ? "\u2026" : ""}${text.slice(a, b)}${b < text.length ? "\u2026" : ""}`;
}

export { FORMER_MEMBER_ALIAS as F, deletedAlias as a, replaceName as b, addMonths as c, deletionDueOn as d, formerMemberPurgeOn as f, ipCutoff as i, mentionsName as m, replaceNameDeep as r, snippetAround as s };
//# sourceMappingURL=privacy2.mjs.map
