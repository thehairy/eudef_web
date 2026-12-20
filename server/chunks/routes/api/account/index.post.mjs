import { d as defineEventHandler, r as requireMember, a as readValidatedBody, f as requestDeletion, u as useDb } from '../../../nitro/nitro.mjs';
import { r as runService } from '../../../_/service.mjs';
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

const Body = z.object({ keepGallery: z.boolean().default(false) }).default({ keepGallery: false });
const index_post = defineEventHandler(async (event) => {
  const auth = await requireMember(event, ["member", "discharged"]);
  const body = await readValidatedBody(event, (b) => Body.parse(b != null ? b : void 0));
  await runService(() => requestDeletion(useDb(), auth.memberId, /* @__PURE__ */ new Date(), body));
  return { ok: true };
});

export { index_post as default };
//# sourceMappingURL=index.post.mjs.map
