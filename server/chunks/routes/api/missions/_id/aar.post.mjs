import { d as defineEventHandler, r as requireMember, a as readValidatedBody, nm as publishAar, u as useDb } from '../../../../nitro/nitro.mjs';
import { r as runService, v as viewerOf, i as idParam } from '../../../../_/service.mjs';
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

const Id = z.number().int().positive();
const Hm = z.string().regex(/^(\d{1,2}:\d{2})?$/);
const Body = z.object({
  result: z.enum(["fulfilled", "partial", "failed"]).nullable(),
  summary: z.string().max(5e3).default(""),
  timeline: z.array(z.object({ time: z.string().max(5), text: z.string().max(512) })).max(100).default([]),
  start: Hm,
  end: Hm,
  factor: z.string().max(10).default("1"),
  seats: z.array(z.object({
    memberId: Id,
    slotId: Id.nullable(),
    newSlot: z.object({ groupId: Id, roleId: Id }).nullable().default(null),
    areaId: Id.nullable().default(null),
    from: Hm.default(""),
    to: Hm.default("")
  })).max(300),
  absences: z.array(z.object({ memberId: Id, status: z.enum(["unexcused", "excused"]), reason: z.string().max(512).default("") })).max(500).default([]),
  extraTraining: z.array(z.object({ areaId: Id, hours: z.number().positive().max(100) })).max(20).default([]),
  pronounce: z.array(Id).max(100).default([]),
  /** Feedback ist Pflicht (bei Hauptevent und Manöver immer); leer = Standard der Eventart */
  feedbackRequired: z.boolean().nullable().default(null),
  /** Zusatzblock Story/Hintergrund/Ziele im Feedbackbogen */
  extraFeedback: z.boolean().default(false),
  abort: z.object({ hours: z.enum(["normal", "none", "partial", "core_inf"]).nullable(), reason: z.string().max(512).default("") }).nullable().default(null)
});
const aar_post = defineEventHandler(async (event) => {
  const auth = await requireMember(event);
  const body = await readValidatedBody(event, Body.parse);
  return runService(() => publishAar(useDb(), viewerOf(auth), idParam(event), body));
});

export { aar_post as default };
//# sourceMappingURL=aar.post.mjs.map
