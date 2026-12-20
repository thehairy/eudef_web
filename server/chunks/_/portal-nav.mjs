import { V as setting, gd as PORTAL_NAV_SETTING, ge as normalizePortalNavSettings, gf as isFeatureTester, gg as arrangeNav, gh as blockedNavPaths, L as auditLog, gi as PORTAL_NAV } from '../nitro/nitro.mjs';
import { eq } from 'drizzle-orm';

const KNOWN = PORTAL_NAV.map((n) => n.to);
async function loadPortalNavSettings(db) {
  const [row] = await db.select({ value: setting.value }).from(setting).where(eq(setting.key, PORTAL_NAV_SETTING)).limit(1);
  return normalizePortalNavSettings(row == null ? void 0 : row.value, KNOWN);
}
async function savePortalNavSettings(db, actor, input) {
  const value = normalizePortalNavSettings(input, KNOWN);
  await db.insert(setting).values({ key: PORTAL_NAV_SETTING, value, updatedById: actor.id }).onDuplicateKeyUpdate({ set: { value, updatedById: actor.id } });
  await db.insert(auditLog).values({
    actorId: actor.id,
    action: "portalNav.settings",
    entity: "setting",
    entityId: PORTAL_NAV_SETTING,
    data: { changed: Object.keys(value.items).length, reordered: value.order.length > 0 }
  });
  return value;
}
async function navFor(db, viewer) {
  if (!viewer) return null;
  const settings = await loadPortalNavSettings(db);
  if (!settings.order.length && !Object.keys(settings.items).length) return { order: [], labels: {}, hidden: [], blocked: [] };
  const who = { isSuperuser: viewer.isSuperuser, isTester: viewer.isSuperuser ? false : await isFeatureTester(db, viewer.id) };
  const arranged = arrangeNav(PORTAL_NAV, settings);
  const blocked = blockedNavPaths(arranged, who);
  const hidden = new Set(blocked);
  let headHidden = false;
  for (const it of arranged) {
    const own = it.visibility === "off" || hidden.has(it.to);
    if (!it.sub) headHidden = own;
    if (own || it.sub && headHidden) hidden.add(it.to);
  }
  const labels = {};
  for (const [to, o] of Object.entries(settings.items)) if (o.label && !hidden.has(to)) labels[to] = o.label;
  return { order: settings.order, labels, hidden: [...hidden], blocked };
}

export { loadPortalNavSettings as l, navFor as n, savePortalNavSettings as s };
//# sourceMappingURL=portal-nav.mjs.map
