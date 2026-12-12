import { pu as teamspeakPresence, pt as publicWeekly, pv as featureEnabled, pw as defineCachedEventHandler, u as useDb, E as useTsEnv } from '../../../nitro/nitro.mjs';
import { p as publicDonationGoal } from '../../../_/donations.mjs';
import { a as orgUnitTiles } from '../../../_/org-chart.mjs';
import 'unhead/server';
import '../../../_/vue.mjs';
import 'unhead/legacy';
import 'unhead/plugins';
import 'drizzle-orm';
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

async function landingLive(db, env, now = /* @__PURE__ */ new Date()) {
  const [tiles, presence, weekly, donations] = await Promise.all([
    orgUnitTiles(db, now).catch(() => []),
    teamspeakPresence(db, env, now).catch(() => ({ enabled: false })),
    publicWeekly(db, now).catch(() => null),
    featureEnabled(db, "shop.donations", null).then((on) => on ? publicDonationGoal(db, now) : null).catch(() => null)
  ]);
  const org = tiles.filter((t) => t.kind !== "unassigned" && t.strength > 0).map((t) => ({ name: t.name, color: t.color, strength: t.strength, active: t.active }));
  const online = presence.enabled && presence.at && !presence.stale ? { teamspeak: presence.ingame.length + presence.others.length, ingame: presence.ingameConfigured ? presence.ingame.length : null } : null;
  return { org, online, weekly, donations };
}

const landingLive_get = defineCachedEventHandler(async () => {
  try {
    return await landingLive(useDb(), useTsEnv());
  } catch (error) {
    console.error("[public/landing-live]", error);
    return { org: [], online: null, weekly: null };
  }
}, { maxAge: 60, name: "public-landing-live", swr: false });

export { landingLive_get as default };
//# sourceMappingURL=landing-live.get.mjs.map
