import { d as defineEventHandler, i5 as getAuth, u as useDb, dE as defaultLandingPage, dA as visibleLandingBlocks } from '../../../nitro/nitro.mjs';
import { c as publicLanding, e as landingToday } from '../../../_/landing.mjs';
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

const landing_get = defineEventHandler(async (event) => {
  var _a;
  let member = false;
  try {
    member = ((_a = await getAuth(event)) == null ? void 0 : _a.state) === "member";
    return await publicLanding(useDb(), { member });
  } catch (error) {
    console.error("[public/landing]", error);
    const page = defaultLandingPage();
    return { blocks: visibleLandingBlocks(page, { member, today: landingToday() }), bg: page.bg };
  }
});

export { landing_get as default };
//# sourceMappingURL=landing.get.mjs.map
