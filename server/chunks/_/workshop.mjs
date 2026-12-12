import { d_ as loadStoredModset, e7 as featuredMods, e8 as workshopInfo, e9 as workshopSummary } from '../nitro/nitro.mjs';
import { inArray } from 'drizzle-orm';

const MAX_AGE_MS = 24 * 60 * 60 * 1e3;
const TIMEOUT_MS = 5e3;
async function fetchWorkshopDetails(apiBase, ids) {
  var _a, _b;
  if (!ids.length) return [];
  const form = new URLSearchParams({ itemcount: String(ids.length) });
  ids.forEach((id, i) => form.set(`publishedfileids[${i}]`, id));
  const res = await fetch(`${apiBase}/ISteamRemoteStorage/GetPublishedFileDetails/v1/`, { method: "POST", body: form, signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) throw new Error(`Steam antwortet mit ${res.status}`);
  const body = await res.json();
  const rows = (_b = (_a = body.response) == null ? void 0 : _a.publishedfiledetails) != null ? _b : [];
  return ids.map((id) => {
    var _a2, _b2;
    const r = rows.find((x) => String(x.publishedfileid) === id);
    const found = (r == null ? void 0 : r.result) === 1;
    return { workshopId: id, title: found ? String((_a2 = r == null ? void 0 : r.title) != null ? _a2 : "").slice(0, 255) : "", description: found ? String((_b2 = r == null ? void 0 : r.description) != null ? _b2 : "").slice(0, 2e4) : "", found };
  });
}
async function loadFeaturedMods(db, apiBase, now = /* @__PURE__ */ new Date()) {
  const m = await loadStoredModset(db);
  if (!m) return [];
  const list = featuredMods(m);
  if (!list.length) return [];
  const ids = list.map((x) => x.workshopId);
  const cached = new Map((await db.select().from(workshopInfo).where(inArray(workshopInfo.workshopId, ids))).map((r) => [r.workshopId, r]));
  const stale = ids.filter((id) => !cached.has(id) || now.getTime() - cached.get(id).fetchedAt.getTime() > MAX_AGE_MS);
  if (stale.length) {
    try {
      for (const d of await fetchWorkshopDetails(apiBase, stale)) {
        const row = { workshopId: d.workshopId, title: d.title, description: d.description, found: d.found, fetchedAt: now };
        await db.insert(workshopInfo).values(row).onDuplicateKeyUpdate({ set: { title: row.title, description: row.description, found: row.found, fetchedAt: now } });
        cached.set(d.workshopId, row);
      }
    } catch (error) {
      console.error("[workshop]", error instanceof Error ? error.message : error);
    }
  }
  return list.map((x) => {
    const c = cached.get(x.workshopId);
    return { name: x.name, workshopId: x.workshopId, summary: (c == null ? void 0 : c.found) ? workshopSummary(c.description) : "" };
  });
}
const CACHE_MS = 5 * 60 * 1e3;
let cache = null;
function cachedFeaturedMods(db, apiBase) {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.value;
  const value = loadFeaturedMods(db, apiBase);
  cache = { at: Date.now(), value };
  value.catch(() => cache = null);
  return value;
}
function invalidateFeaturedMods() {
  cache = null;
}

export { cachedFeaturedMods as c, invalidateFeaturedMods as i };
//# sourceMappingURL=workshop.mjs.map
