import { d as defineEventHandler, a as readValidatedBody, u as useDb, hY as YEAR_REVIEW_CHAPTERS, hZ as YEAR_REVIEW_DESIGNS } from '../../../nitro/nitro.mjs';
import { b as requireSuperuser, r as runService } from '../../../_/service.mjs';
import { z } from 'zod';
import { y as yearReviewReach, s as saveYearReviewSettings } from '../../../_/year-review.mjs';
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

const Day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const Body = z.object({
  enabled: z.boolean(),
  year: z.number().int().min(2e3).max(2100),
  showFrom: Day,
  showUntil: Day,
  designs: z.array(z.enum(YEAR_REVIEW_DESIGNS)).min(1).max(2),
  defaultDesign: z.enum(YEAR_REVIEW_DESIGNS),
  chapters: z.object(Object.fromEntries(YEAR_REVIEW_CHAPTERS.map((k) => [k, z.boolean()]))),
  minOperations: z.number().int().min(0).max(50)
});
const index_post = defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event);
  const body = await readValidatedBody(event, Body.parse);
  const db = useDb();
  const settings = await runService(() => saveYearReviewSettings(db, { id: auth.memberId, callsign: auth.card.callsign }, body));
  return { settings, reach: await yearReviewReach(db, settings.year, settings.minOperations) };
});

export { index_post as default };
//# sourceMappingURL=index18.post.mjs.map
