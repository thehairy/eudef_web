import { d as defineEventHandler, r as requireMember, a as readValidatedBody, lE as galleryAction, u as useDb, lF as GALLERY_IMAGE, lG as GALLERY_REPORT_REASONS, lH as GALLERY_DELETE_REASONS } from '../../../nitro/nitro.mjs';
import { r as runService, v as viewerOf, i as idParam } from '../../../_/service.mjs';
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

const keys = (o) => Object.keys(o);
const Note = z.string().max(GALLERY_IMAGE.noteMax).optional();
const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("vote"), on: z.boolean() }),
  z.object({ action: z.literal("like"), on: z.boolean() }),
  z.object({ action: z.literal("report"), reason: z.enum(keys(GALLERY_REPORT_REASONS)), note: Note }),
  z.object({ action: z.literal("untagSelf") }),
  z.object({ action: z.literal("tags"), memberIds: z.array(z.number().int().positive()).max(60) }),
  z.object({ action: z.literal("edit"), title: z.string().max(GALLERY_IMAGE.titleMax), phase: z.string().max(64).default("") }),
  z.object({ action: z.literal("deleteOwn") }),
  z.object({ action: z.literal("delete"), reason: z.enum(keys(GALLERY_DELETE_REASONS)), note: Note }),
  z.object({ action: z.literal("release") }),
  z.object({ action: z.literal("restore") }),
  z.object({ action: z.literal("purge") }),
  z.object({ action: z.literal("untag"), memberId: z.number().int().positive() })
]);
const index_post = defineEventHandler(async (event) => {
  const auth = await requireMember(event);
  const body = await readValidatedBody(event, Body.parse);
  return runService(() => galleryAction(useDb(), viewerOf(auth), idParam(event), body));
});

export { index_post as default };
//# sourceMappingURL=index.post.mjs.map
