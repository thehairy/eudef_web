import { d as defineEventHandler, a as readValidatedBody, di as saveGallerySettings, u as useDb, dj as GALLERY_PUBLIC_MODES, dk as GALLERY_LIMITS } from '../../../../nitro/nitro.mjs';
import { b as requireSuperuser, r as runService, a as actorOf } from '../../../../_/service.mjs';
import { z } from 'zod';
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
import 'web-push';
import 'node:tls';
import 'node:net';
import 'node:dgram';
import 'node:url';
import '@iconify/utils';
import 'consola';

const n = ([lo, hi]) => z.number().int().min(lo).max(hi);
const Body = z.object({
  uploadDays: n(GALLERY_LIMITS.uploadDays),
  maxPerMission: n(GALLERY_LIMITS.maxPerMission),
  maxInputMb: n(GALLERY_LIMITS.maxInputMb),
  hideAt: n(GALLERY_LIMITS.hideAt),
  trashDays: n(GALLERY_LIMITS.trashDays),
  voting: z.boolean(),
  publicWeekly: z.enum(GALLERY_PUBLIC_MODES)
});
const settings_post = defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event);
  const body = await readValidatedBody(event, Body.parse);
  return runService(() => saveGallerySettings(useDb(), actorOf(auth), body));
});

export { settings_post as default };
//# sourceMappingURL=settings.post.mjs.map
