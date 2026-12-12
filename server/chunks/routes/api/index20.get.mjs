import { d as defineEventHandler, r as requireMember, u as useDb, q3 as myWishes, bk as githubConfig, q4 as nextWishKeys, h1 as loadTicketConfig, q5 as WISH_KINDS, q6 as fieldsForKind } from '../../nitro/nitro.mjs';
import 'unhead/server';
import '../../_/vue.mjs';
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

const index_get = defineEventHandler(async (event) => {
  const auth = await requireMember(event);
  const db = useDb();
  const [wishes, next, cfg] = await Promise.all([myWishes(db, auth.memberId, githubConfig(event)), nextWishKeys(db), loadTicketConfig(db)]);
  const form = {
    fields: Object.fromEntries(WISH_KINDS.map((k) => [k, fieldsForKind(cfg, k).filter((f) => f.member === "edit").map((f) => ({ id: f.id, name: f.name, type: f.type, options: f.options, required: f.required, help: f.help }))])),
    templates: cfg.templates,
    components: cfg.sys.component.on && cfg.sys.component.member === "edit" ? cfg.components.filter((c) => c.id !== "dev").map((c) => ({ id: c.id, name: c.name })) : []
  };
  return { wishes, next, form };
});

export { index_get as default };
//# sourceMappingURL=index20.get.mjs.map
