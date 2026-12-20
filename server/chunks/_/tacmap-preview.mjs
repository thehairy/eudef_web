import { qV as PLANOPS_ORIGIN, bt as mission, F as ServiceError, pi as briefing, pj as normalizeBriefing, qW as parsePlanopsLink, kr as loadMissionState, qX as blockVisibleTo, qY as planopsPreviewUrl, bE as sniffImage } from '../nitro/nitro.mjs';
import { a as blockViewerOf } from './briefing-visibility.mjs';
import { eq } from 'drizzle-orm';

const PREVIEW_TTL_MS = 30 * 60 * 1e3;
const MAX_BYTES = 6 * 1024 * 1024;
const MAX_ENTRIES = 60;
const TIMEOUT_MS = 3e4;
const cache = /* @__PURE__ */ new Map();
const inflight = /* @__PURE__ */ new Map();
async function download(ref, phase, fetcher, base) {
  let res;
  const url = planopsPreviewUrl(ref, 1024, phase).replace(PLANOPS_ORIGIN, base.replace(/\/+$/, ""));
  try {
    res = await fetcher(url, { signal: AbortSignal.timeout(TIMEOUT_MS), headers: { "Accept": "image/*", "User-Agent": "EUDEF-Portal (Lagekarte)" } });
  } catch {
    throw new ServiceError("PLANOPS ist gerade nicht erreichbar.", 502);
  }
  if (res.status === 403 || res.status === 401) throw new ServiceError("PLANOPS verweigert den Zugriff. Ist der Nur-lesen-Link noch g\xFCltig?", 502);
  if (!res.ok) throw new ServiceError(`PLANOPS hat kein Vorschaubild geliefert (${res.status}).`, 502);
  const data = Buffer.from(await res.arrayBuffer());
  if (data.length > MAX_BYTES) throw new ServiceError("Das Vorschaubild von PLANOPS ist zu gro\xDF.", 502);
  const mime = sniffImage(data);
  if (!mime) throw new ServiceError("PLANOPS hat kein Bild geliefert.", 502);
  return { at: Date.now(), mime, data };
}
async function planopsPreview(ref, phase, opts = {}) {
  var _a, _b, _c;
  const key = `${ref.id}|${ref.token}|${phase != null ? phase : ""}`;
  const now = (_a = opts.now) != null ? _a : Date.now();
  const hit = cache.get(key);
  if (hit && !opts.refresh && now - hit.at < PREVIEW_TTL_MS) return hit;
  const running = inflight.get(key);
  if (running) return running;
  const p = download(ref, phase, (_b = opts.fetcher) != null ? _b : ((u, i) => fetch(u, i)), (_c = opts.base) != null ? _c : PLANOPS_ORIGIN).then((e) => {
    cache.delete(key);
    cache.set(key, e);
    while (cache.size > MAX_ENTRIES) cache.delete(cache.keys().next().value);
    return e;
  }).finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}
async function missionMapRef(db, missionId, opts = {}) {
  var _a, _b;
  const [m] = await db.select({ status: mission.status }).from(mission).where(eq(mission.id, missionId));
  if (!m || opts.guest && m.status !== "published") throw new ServiceError("Mission nicht gefunden.", 404);
  const [brief] = await db.select({ data: briefing.data }).from(briefing).where(eq(briefing.missionId, missionId));
  const b = normalizeBriefing((_a = brief == null ? void 0 : brief.data) != null ? _a : {});
  const map = b.map;
  const ref = map ? parsePlanopsLink(map.view) : null;
  if (!ref || opts.guest && !(map == null ? void 0 : map.guest)) throw new ServiceError("Keine Lagekarte hinterlegt.", 404);
  const block = (_b = b.blocks) == null ? void 0 : _b.find((x) => x.t === "karte" && x.on);
  if ((block == null ? void 0 : block.vis) && (opts.guest || opts.member)) {
    const st = await loadMissionState(db, missionId);
    if (!st) throw new ServiceError("Mission nicht gefunden.", 404);
    const w = opts.guest ? { ...blockViewerOf(st, { memberId: 0, permissions: [] }), all: false } : blockViewerOf(st, opts.member);
    if (!blockVisibleTo(block, w)) throw new ServiceError("Keine Lagekarte hinterlegt.", 404);
  }
  return ref;
}

export { missionMapRef as m, planopsPreview as p };
//# sourceMappingURL=tacmap-preview.mjs.map
