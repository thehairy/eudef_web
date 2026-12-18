import { d as defineEventHandler, r as requireMember, u as useDb } from '../../../nitro/nitro.mjs';
import { v as viewerOf } from '../../../_/service.mjs';
import { w as wizardData } from '../../../_/mission-create.mjs';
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
import '../../../_/mission-admin.mjs';
import '../../../_/radio.mjs';
import '../../../_/modset.mjs';
import '../../../_/workshop.mjs';
import '../../../_/landing.mjs';
import '../../../_/public-mission.mjs';
import '../../../_/briefing-visibility.mjs';

const wizard_get = defineEventHandler(async (event) => {
  const auth = await requireMember(event);
  return wizardData(useDb(), viewerOf(auth));
});

export { wizard_get as default };
//# sourceMappingURL=wizard.get.mjs.map
