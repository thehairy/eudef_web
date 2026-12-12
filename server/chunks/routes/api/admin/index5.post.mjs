import { d as defineEventHandler, Y as requirePermission, a as readValidatedBody, u as useDb, bI as useRuntimeConfig, bJ as postChangelogToDiscord, bK as unpublishChangelogEntry, bL as unscheduleChangelogEntry, bk as githubConfig, by as githubReady, bM as allLiveIn, bD as loadPullList, bN as publishChangelogEntry, bO as deleteChangelogEntry, bP as saveChangelogEntry, bQ as createChangelogDraft, bR as ChangelogEntryInput, bS as PublishInput } from '../../../nitro/nitro.mjs';
import { a as actorOf, r as runService } from '../../../_/service.mjs';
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

const id = z.number().int().positive();
const Body = z.discriminatedUnion("op", [
  z.object({ op: z.literal("create"), title: z.string().trim().min(1).max(160).optional() }),
  z.object({ op: z.literal("save"), id, entry: ChangelogEntryInput }),
  z.object({ op: z.literal("delete"), id }),
  z.object({ op: z.literal("publish"), id, publish: PublishInput }),
  z.object({ op: z.literal("unschedule"), id }),
  z.object({ op: z.literal("unpublish"), id }),
  /* In den Changelog-Channel auf Discord posten (auch erneut) */
  z.object({ op: z.literal("discord"), id })
]);
const index_post = defineEventHandler(async (event) => {
  var _a;
  const auth = await requirePermission(event, "changelog.edit");
  const body = await readValidatedBody(event, Body.parse);
  const db = useDb();
  const actor = actorOf(auth);
  const siteUrl = String((_a = useRuntimeConfig().public.siteUrl) != null ? _a : "");
  return runService(async () => {
    switch (body.op) {
      case "create":
        return createChangelogDraft(db, actor, /* @__PURE__ */ new Date(), body.title);
      case "save":
        return saveChangelogEntry(db, actor, body.id, body.entry);
      case "delete":
        return deleteChangelogEntry(db, actor, body.id);
      case "publish": {
        const cfg = githubConfig(event);
        const allLive = async (prs) => {
          if (!githubReady(cfg)) return null;
          try {
            return await allLiveIn(await loadPullList(cfg))(prs);
          } catch {
            return null;
          }
        };
        return publishChangelogEntry(db, actor, body.id, body.publish, { siteUrl, allLive });
      }
      case "unschedule":
        return unscheduleChangelogEntry(db, actor, body.id);
      case "unpublish":
        return unpublishChangelogEntry(db, actor, body.id);
      case "discord":
        return postChangelogToDiscord(db, actor, body.id, siteUrl);
    }
  });
});

export { index_post as default };
//# sourceMappingURL=index5.post.mjs.map
