import { d as defineEventHandler, r as requireMember, u as useDb, ir as changelogViewerOf, is as loadPublishedChangelog, it as loadChangelogSeen } from '../../nitro/nitro.mjs';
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
  var _a;
  const auth = await requireMember(event);
  const db = useDb();
  const viewer = changelogViewerOf(auth.permissions, auth.card.isSuperuser);
  const [entries, seenAt] = await Promise.all([loadPublishedChangelog(db, viewer), loadChangelogSeen(db, auth.memberId)]);
  return {
    entries,
    seenAt: (_a = seenAt == null ? void 0 : seenAt.toISOString()) != null ? _a : null,
    canEdit: auth.permissions.includes("changelog.edit")
  };
});

export { index_get as default };
//# sourceMappingURL=index3.get.mjs.map
