import { d as defineEventHandler, r as readValidatedBody } from '../../../../nitro/nitro.mjs';
import { e as requirePermission } from '../../../../_/auth.mjs';
import { r as runService, a as actorOf, i as idParam } from '../../../../_/service.mjs';
import { u as useDb } from '../../../../_/db.mjs';
import { z } from 'zod';
import { h as recordTechcheck, T as TECHCHECK_RESULTS, j as TECHCHECK_EXPERIENCE, k as TECHCHECK_CHECKS, m as TECHCHECK_MODS } from '../../../../_/member-admin.mjs';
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
import '../../../../_/people.mjs';

const triState = z.boolean().nullable().optional().default(null);
const keys = (list) => Object.fromEntries(list.map((x) => [x.key, triState]));
const Body = z.object({
  day: z.iso.date(),
  birthYear: z.number().int().nullable().default(null),
  foundVia: z.string().trim().max(200).default(""),
  experience: z.enum(TECHCHECK_EXPERIENCE).nullable().default(null),
  armaHours: z.number().nullable().default(null),
  mods: z.object(keys(TECHCHECK_MODS)).default({ ace: null, kat: null, acre: null }),
  checks: z.object(keys(TECHCHECK_CHECKS)).default({ teamspeak: null, microphone: null, radio: null, modset: null, server: null }),
  dlcs: z.array(z.string().trim().min(1).max(64)).max(30).default([]),
  previousUnits: z.string().trim().max(300).default(""),
  remark: z.string().trim().max(2e3).default(""),
  result: z.enum(TECHCHECK_RESULTS.map((r) => r.key)).nullable().default(null),
  completeStep: z.boolean().default(false),
  takeRecruiter: z.boolean().default(false)
});
const techcheck_post = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "person.notes");
  const { completeStep, takeRecruiter, ...input } = await readValidatedBody(event, Body.parse);
  return runService(() => recordTechcheck(useDb(), actorOf(auth), idParam(event), input, {
    completeStep,
    takeRecruiter,
    canOnboard: auth.permissions.includes("member.onboard")
  }));
});

export { techcheck_post as default };
//# sourceMappingURL=techcheck.post.mjs.map
