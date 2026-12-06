import { d as defineEventHandler, r as readValidatedBody } from '../../../nitro/nitro.mjs';
import { r as requireMember, s as saveSettings, S as SLOT_VIEWS, A as ACCENTS } from '../../../_/auth.mjs';
import { u as useDb } from '../../../_/db.mjs';
import { z } from 'zod';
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

const Body = z.object({
  notifyMissions: z.boolean(),
  notifySlot: z.boolean(),
  notifyFeedback: z.boolean(),
  notifyPromotion: z.boolean(),
  accent: z.enum(ACCENTS),
  slotView: z.enum(SLOT_VIEWS)
}).partial().strict();
const settings_patch = defineEventHandler(async (event) => {
  const auth = await requireMember(event, ["member", "discharged"]);
  const patch = await readValidatedBody(event, Body.parse);
  return saveSettings(useDb(), auth.memberId, patch);
});

export { settings_patch as default };
//# sourceMappingURL=settings.patch.mjs.map
