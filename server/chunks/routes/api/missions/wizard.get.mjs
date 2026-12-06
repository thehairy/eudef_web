import { d as defineEventHandler } from '../../../nitro/nitro.mjs';
import { r as requireMember } from '../../../_/auth.mjs';
import { u as useDb } from '../../../_/db.mjs';
import { v as viewerOf } from '../../../_/service.mjs';
import { w as wizardData } from '../../../_/mission-create.mjs';
import 'unhead/server';
import '../../../_/vue.mjs';
import 'unhead/legacy';
import 'unhead/plugins';
import 'node:http';
import 'node:https';
import 'node:events';
import 'node:buffer';
import 'node:fs';
import 'node:path';
import 'node:crypto';
import 'node:url';
import '@iconify/utils';
import 'consola';
import 'drizzle-orm';
import 'drizzle-orm/mysql2';
import 'mysql2/promise';
import 'drizzle-orm/mysql-core';
import '../../../_/member-admin.mjs';
import '../../../_/people.mjs';
import '../../../_/mission-actions.mjs';
import '../../../_/aar.mjs';
import '../../../_/rank-times.mjs';
import '../../../_/records.mjs';
import '../../../_/unlock.mjs';
import '../../../_/briefing.mjs';
import '../../../_/mission-admin.mjs';
import '../../../_/briefing-attachments.mjs';

const wizard_get = defineEventHandler(async (event) => {
  const auth = await requireMember(event);
  return wizardData(useDb(), viewerOf(auth));
});

export { wizard_get as default };
//# sourceMappingURL=wizard.get.mjs.map
