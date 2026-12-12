import { d as defineEventHandler, Y as requirePermission, bx as readBody, u as useDb, bk as githubConfig, by as githubReady, G as createError, bz as runGithub, bA as InboxAction, bB as changelogInboxAction, bC as syncChangelogInbox, bD as loadPullList, bE as syncAllExtraRepos, bn as useSecretKey } from '../../../../nitro/nitro.mjs';
import { r as runService, a as actorOf } from '../../../../_/service.mjs';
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

const inbox_post = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "changelog.edit");
  const raw = await readBody(event);
  const db = useDb();
  if (raw && typeof raw === "object" && raw.op === "sync") {
    const cfg = githubConfig(event);
    if (!githubReady(cfg)) throw createError({ statusCode: 409, message: "GitHub ist nicht eingerichtet (NUXT_GITHUB_REPO).", data: { message: "GitHub ist nicht eingerichtet (NUXT_GITHUB_REPO)." } });
    return runGithub(async () => {
      const added = await syncChangelogInbox(db, (await loadPullList(cfg)).entries);
      const extra = await syncAllExtraRepos(db, cfg, useSecretKey(), Date.now());
      return { added: added + extra.added };
    });
  }
  const action = InboxAction.safeParse(raw);
  if (!action.success) throw createError({ statusCode: 400, message: "Ung\xFCltige Eingabe.", data: { message: "Ung\xFCltige Eingabe." } });
  return runService(() => changelogInboxAction(db, actorOf(auth), action.data));
});

export { inbox_post as default };
//# sourceMappingURL=inbox.post.mjs.map
