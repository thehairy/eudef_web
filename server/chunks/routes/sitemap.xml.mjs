import { d as defineEventHandler, X as setHeader, qt as defineCachedFunction, u as useDb, aU as mission } from '../nitro/nitro.mjs';
import { s as siteOrigin } from '../_/site-origin.mjs';
import { eq, desc } from 'drizzle-orm';
import 'unhead/server';
import '../_/vue.mjs';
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

const STATIC_PAGES = [
  { path: "/", changefreq: "daily", priority: "1.0" },
  { path: "/status", changefreq: "hourly", priority: "0.5" }
];
const MISSION_LIMIT = 300;
const xml = (v) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const publishedMissions = defineCachedFunction(() => useDb().select({ id: mission.id, startsAt: mission.startsAt }).from(mission).where(eq(mission.status, "published")).orderBy(desc(mission.startsAt)).limit(MISSION_LIMIT), { maxAge: 3600, name: "sitemap-missions" });
const sitemap_xml = defineEventHandler(async (event) => {
  const origin = siteOrigin(event);
  const missions = await publishedMissions().catch((error) => {
    console.error("[sitemap]", error);
    return [];
  });
  const urls = [
    ...STATIC_PAGES.map((p) => `<url><loc>${xml(origin + p.path)}</loc><changefreq>${p.changefreq}</changefreq><priority>${p.priority}</priority></url>`),
    ...missions.map((m) => `<url><loc>${xml(`${origin}/einsatz/${m.id}`)}</loc><lastmod>${new Date(m.startsAt).toISOString().slice(0, 10)}</lastmod><priority>0.6</priority></url>`)
  ];
  setHeader(event, "content-type", "application/xml; charset=utf-8");
  setHeader(event, "cache-control", "public, max-age=3600");
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.join("\n")}
</urlset>
`;
});

export { sitemap_xml as default };
//# sourceMappingURL=sitemap.xml.mjs.map
