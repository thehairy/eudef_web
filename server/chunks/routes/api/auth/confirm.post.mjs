import { d as defineEventHandler, I as requireAuth, a as readValidatedBody, u as useDb, h$ as confirmIdentity, i0 as writeLoginLog, i1 as requestIp, i2 as describeDevice, i3 as getHeader, i4 as denyIdentity } from '../../../nitro/nitro.mjs';
import { z } from 'zod';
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
import 'web-push';
import 'node:tls';
import 'node:net';
import 'node:dgram';
import 'node:url';
import '@iconify/utils';
import 'consola';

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
