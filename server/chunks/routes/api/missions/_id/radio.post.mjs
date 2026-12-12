import { L as ListRadioSchema, R as RadioSettingSchema } from '../../../../_/mission-schemas.mjs';
import { d as defineEventHandler, r as requireMember, a as readValidatedBody, u as useDb, iB as loadMissionState, G as createError, oc as canManageMission } from '../../../../nitro/nitro.mjs';
import { i as idParam, v as viewerOf, r as runService, a as actorOf } from '../../../../_/service.mjs';
import { z } from 'zod';
import { a as leadGroupsOf, s as saveMissionRadio } from '../../../../_/radio.mjs';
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

const Setting = RadioSettingSchema.nullable();
const Body = z.object({
  nets: ListRadioSchema.shape.nets.optional(),
  teams: z.record(z.string().max(32), z.object({
    sr: Setting.optional(),
    lr: z.string().max(32).nullable().optional(),
    reportsTo: z.string().max(32).optional(),
    squads: z.record(z.string().max(8), Setting).optional()
  })).optional()
});
const radio_post = defineEventHandler(async (event) => {
  const auth = await requireMember(event);
  const body = await readValidatedBody(event, Body.parse);
  const db = useDb();
  const id = idParam(event);
  const v = viewerOf(auth);
  await runService(async () => {
    const st = await loadMissionState(db, id);
    if (!st) throw createError({ statusCode: 404, statusMessage: "Mission nicht gefunden." });
    if (st.m.status === "cancelled") throw createError({ statusCode: 409, statusMessage: "Die Mission ist abgesagt." });
    const scope = canManageMission(st, { memberId: v.id, permissions: v.permissions }) ? "all" : leadGroupsOf(st.groups, st.assignment, v.id);
    if (scope !== "all" && !scope.length) throw createError({ statusCode: 403, statusMessage: "Den Funkplan \xE4ndern Zeus, Missionsbauer und Teamf\xFChrer (f\xFCr ihr Team)." });
    await saveMissionRadio(db, actorOf(auth), id, body, scope);
  });
  return { ok: true };
});

export { radio_post as default };
//# sourceMappingURL=radio.post.mjs.map
