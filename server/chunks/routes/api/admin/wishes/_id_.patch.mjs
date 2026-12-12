import { d as defineEventHandler, a as readValidatedBody, hl as UpdateInput, hm as writeConfig, hn as deployConfigFor, bk as githubConfig, ho as updateWish, u as useDb } from '../../../../nitro/nitro.mjs';
import { b as requireSuperuser, i as idParam, r as runService, a as actorOf } from '../../../../_/service.mjs';
import { s as siteOrigin } from '../../../../_/site-origin.mjs';
import 'unhead/server';
import '../../../../_/vue.mjs';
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

const _id__patch = defineEventHandler(async (event) => {
  var _a;
  const auth = await requireSuperuser(event);
  const id = idParam(event);
  const body = await readValidatedBody(event, UpdateInput.parse);
  const link = ((_a = body.pulls) == null ? void 0 : _a.length) ? { cfg: writeConfig(githubConfig(event), await deployConfigFor(event, auth.memberId)), origin: siteOrigin(event) } : null;
  return runService(() => updateWish(useDb(), actorOf(auth), id, body, /* @__PURE__ */ new Date(), link));
});

export { _id__patch as default };
//# sourceMappingURL=_id_.patch.mjs.map
