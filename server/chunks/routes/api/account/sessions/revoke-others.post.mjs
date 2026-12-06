import { d as defineEventHandler } from '../../../../nitro/nitro.mjs';
import { r as requireMember, d as revokeOtherSessions } from '../../../../_/auth.mjs';
import { u as useDb } from '../../../../_/db.mjs';
import 'unhead/server';
import '../../../../_/vue.mjs';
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

const revokeOthers_post = defineEventHandler(async (event) => {
  const auth = await requireMember(event, ["member", "discharged"]);
  const revoked = await revokeOtherSessions(useDb(), auth.discordId, auth.session.idHash);
  return { revoked };
});

export { revokeOthers_post as default };
//# sourceMappingURL=revoke-others.post.mjs.map
