import { d as defineEventHandler, I as requireAuth, a as readValidatedBody, h_ as requestClaim, u as useDb } from '../../../nitro/nitro.mjs';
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

const Body = z.object({
  callsign: z.string().trim().min(1, "Bitte gib dein Callsign ein.").max(64)
});
const claim_post = defineEventHandler(async (event) => {
  var _a, _b;
  const auth = await requireAuth(event, ["new", "guest", "claim_pending"]);
  const { callsign } = await readValidatedBody(event, Body.parse);
  await requestClaim(useDb(), { discordId: auth.discordId, discordName: (_b = (_a = auth.discord) == null ? void 0 : _a.name) != null ? _b : "", callsign });
  return { ok: true };
});

export { claim_post as default };
//# sourceMappingURL=claim.post.mjs.map
