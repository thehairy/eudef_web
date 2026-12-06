import { d as defineEventHandler, r as readValidatedBody, h as getHeader } from '../../../nitro/nitro.mjs';
import { o as requireAuth, u as confirmIdentity, w as writeLoginLog, v as requestIp, x as denyIdentity } from '../../../_/auth.mjs';
import { u as useDb } from '../../../_/db.mjs';
import { z } from 'zod';
import { d as describeDevice } from '../../../_/device.mjs';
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

const Body = z.object({ answer: z.enum(["yes", "no"]) });
const confirm_post = defineEventHandler(async (event) => {
  var _a, _b;
  const auth = await requireAuth(event, ["confirm"]);
  const { answer } = await readValidatedBody(event, Body.parse);
  const identity = auth.identity;
  const db = useDb();
  if (answer === "yes") {
    await confirmIdentity(db, { discordId: auth.discordId, discordName: (_b = (_a = auth.discord) == null ? void 0 : _a.name) != null ? _b : "", identity });
    await writeLoginLog(db, identity.memberId, { device: describeDevice(getHeader(event, "user-agent")), ip: requestIp(event) });
  } else {
    await denyIdentity(db, { discordId: auth.discordId, identity });
  }
  return { ok: true };
});

export { confirm_post as default };
//# sourceMappingURL=confirm.post.mjs.map
