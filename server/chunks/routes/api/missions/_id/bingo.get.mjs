import { d as defineEventHandler, r as requireMember, pq as bingoState, u as useDb } from '../../../../nitro/nitro.mjs';
import { r as runService, i as idParam, v as viewerOf } from '../../../../_/service.mjs';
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

const bingo_get = defineEventHandler(async (event) => {
  const auth = await requireMember(event);
  return runService(() => bingoState(useDb(), idParam(event), viewerOf(auth), /* @__PURE__ */ new Date(), { readOnly: !!auth.viewAs }));
});

export { bingo_get as default };
//# sourceMappingURL=bingo.get.mjs.map
