function missionStats(ops) {
  var _a;
  let n = 0;
  let sum = 0;
  let mainEvents = 0;
  let countedOffDuties = 0;
  for (const o of ops) {
    const d = (_a = o.durationHours) != null ? _a : 0;
    if (!(d > 0)) continue;
    if (o.type === "main_event") mainEvents++;
    else if (o.type === "off_duty" && o.offDutyCounted) countedOffDuties++;
    else continue;
    n++;
    sum += d;
  }
  return { avg: n ? sum / n : 0, n, mainEvents, countedOffDuties };
}
function rankDays(row, avg) {
  var _a, _b;
  const raw = avg > 0 ? (row.kiHours || 0) / avg * 7 : null;
  const reg = (_a = row.fixedRegularDays) != null ? _a : row.minTimeFactor != null && raw != null ? Math.round(raw) : null;
  const min = (_b = row.fixedMinDays) != null ? _b : row.minTimeFactor != null && raw != null ? Math.round(raw * row.minTimeFactor) : null;
  if (reg == null && min == null) return null;
  return { min, reg, fixed: row.fixedMinDays != null || row.fixedRegularDays != null };
}
function rankDaysText(d) {
  var _a, _b;
  return d ? `${(_a = d.min) != null ? _a : "\u2014"} / ${(_b = d.reg) != null ? _b : "\u2014"}` : "/";
}

export { rankDaysText as a, missionStats as m, rankDays as r };
//# sourceMappingURL=rank-times.mjs.map
