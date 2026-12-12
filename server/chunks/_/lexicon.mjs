import { z } from 'zod';
import { dQ as area, dR as areaTransfer, dS as rankGroup, cv as career, cu as rankTrack, aB as rank, dT as operation, dU as loadPromotionAreaLabels, dV as activeCalcRules, dW as rankDaysText, dX as insigniaOf, F as ServiceError, V as setting, L as auditLog } from '../nitro/nitro.mjs';
import { asc, eq } from 'drizzle-orm';

const fmtHours = (n) => (Math.round(n * 100) / 100).toString().replace(".", ",");
const fmtFactor = (f) => String(f).replace(".", ",");
async function lexiconData(db) {
  const [areas, transfers, groups, tracks, ranks, ops, guides, labels, calc] = await Promise.all([
    db.select().from(area).orderBy(asc(area.sort), asc(area.id)),
    db.select().from(areaTransfer),
    db.select().from(rankGroup).orderBy(asc(rankGroup.sort), asc(rankGroup.id)),
    db.select({ id: rankTrack.id, name: rankTrack.name, career: career.name }).from(rankTrack).innerJoin(career, eq(career.id, rankTrack.careerId)).orderBy(asc(rankTrack.sort), asc(rankTrack.id)),
    db.select().from(rank).orderBy(asc(rank.sort), asc(rank.id)),
    db.select({ type: operation.type, durationHours: operation.durationHours, offDutyCounted: operation.offDutyCounted }).from(operation),
    loadGuides(db),
    loadPromotionAreaLabels(db),
    activeCalcRules(db)
  ]);
  const { missionStats, rankDays } = calc.promotion;
  const stats = missionStats(ops);
  const areaName = new Map(areas.map((a) => [a.id, a.name]));
  const groupOf = new Map(groups.map((g) => [g.id, g]));
  return {
    areas: areas.map((a) => {
      const out = transfers.filter((t) => t.fromAreaId === a.id && t.toAreaId !== a.id && areaName.has(t.toAreaId));
      return {
        code: a.code,
        name: a.name,
        color: a.color,
        rules: out.length ? `gibt weiter: ${out.map((t) => `${areaName.get(t.toAreaId)} \xD7 ${fmtFactor(t.factor)}`).join(", ")}` : "keine Weitergabe"
      };
    }),
    /** Kürzel und Namen der Bereiche der Beförderungsvoraussetzungen aus 06.2 */
    labels,
    rankGroups: groups.map((g) => ({ name: g.name, color: g.color })),
    stats: {
      avgText: `${fmtHours(stats.avg)} h`,
      basis: `${stats.mainEvents} Hauptevents${stats.countedOffDuties ? ` + ${stats.countedOffDuties} gewertete Offduties` : ""}`
    },
    tracks: tracks.map((t) => ({
      name: t.name,
      career: `Laufbahn ${t.career}`,
      rows: ranks.filter((r) => r.trackId === t.id).map((r) => {
        var _a;
        const g = groupOf.get(r.groupId);
        const sub = [r.func, r.note, r.extraRequirement, r.platoonLeadHours ? `${labels.platoonLead.code} ${fmtHours(r.platoonLeadHours)} h` : "", r.missionSupportHours ? `${labels.missionSupport.code} ${fmtHours(r.missionSupportHours)} h` : ""].filter(Boolean).join(" \xB7 ");
        return {
          id: r.id,
          name: r.name,
          abbr: r.abbr,
          insignia: insigniaOf(r),
          groupColor: (_a = g == null ? void 0 : g.color) != null ? _a : "#7C8595",
          appointment: r.appointment,
          ki: r.kiHours ? fmtHours(r.kiHours) : "\u2013",
          kiTotal: r.kiTotalHours ? fmtHours(r.kiTotalHours) : "\u2013",
          lead: r.leadHours ? fmtHours(r.leadHours) : "\u2013",
          days: rankDaysText(rankDays({ kiHours: r.kiHours, minTimeFactor: r.minTimeFactor, fixedMinDays: r.fixedMinDays, fixedRegularDays: r.fixedRegularDays }, stats.avg)),
          sub
        };
      })
    })).filter((t) => t.rows.length),
    guides
  };
}
const GUIDES_KEY = "lexicon.guides";
const Guide = z.object({
  code: z.string().trim().max(8),
  title: z.string().trim().min(1).max(120),
  /** Leer = noch kein Guide („folgt“); `#rangordnung` springt zur Rangordnung dieser Seite */
  url: z.string().trim().max(500).refine((u) => u === "" || u.startsWith("#") || /^https:\/\/\S+$/.test(u), "Adresse mit https:// oder #anker")
});
const DEFAULT_GUIDES = [
  { code: "ACE", title: "Medizinsystem & Interaktionsmen\xFC", url: "" },
  { code: "ACRE", title: "Funkger\xE4te, Netze & Funkdisziplin", url: "" },
  { code: "PERF", title: "Performance-Optimierung", url: "" },
  { code: "RANG", title: "R\xE4nge & Bef\xF6rderungen", url: "#rangordnung" }
];
async function loadGuides(db) {
  const [row] = await db.select({ value: setting.value }).from(setting).where(eq(setting.key, GUIDES_KEY));
  if (!row) return DEFAULT_GUIDES;
  const parsed = z.array(Guide).safeParse(row.value);
  return parsed.success ? parsed.data : DEFAULT_GUIDES;
}
async function saveGuides(db, actor, guides) {
  if (guides.length > 30) throw new ServiceError("H\xF6chstens 30 Guides.");
  await db.insert(setting).values({ key: GUIDES_KEY, value: guides, updatedById: actor.id }).onDuplicateKeyUpdate({ set: { value: guides, updatedById: actor.id } });
  await db.insert(auditLog).values({ actorId: actor.id, action: "lexicon.guides", entity: "setting", entityId: GUIDES_KEY, data: { count: guides.length } });
  return { ok: true };
}

export { Guide as G, lexiconData as l, saveGuides as s };
//# sourceMappingURL=lexicon.mjs.map
