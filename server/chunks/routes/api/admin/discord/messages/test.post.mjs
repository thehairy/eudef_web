import { d as defineEventHandler, bx as readBody, cr as useDiscordRuntime, cU as parseMessageInput, F as ServiceError, cQ as sampleVars, u as useDb, bI as useRuntimeConfig, cO as getRequestURL, cW as buildMessage, cX as MESSAGE_DEFS, cY as settingsPingRole, cZ as renderedProblems, c_ as sendDirect, cA as botConfigOf, c$ as postMessage, cV as MessagesInput, d0 as MESSAGE_KEYS } from '../../../../../nitro/nitro.mjs';
import { b as requireSuperuser, r as runService } from '../../../../../_/service.mjs';
import { z } from 'zod';
import 'unhead/server';
import '../../../../../_/vue.mjs';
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

const Id = z.string().trim().regex(/^\d{5,32}$/);
const Body = z.object({
  /** Test in einen Channel … */
  channelId: Id.or(z.literal("")).default(""),
  /** … oder als Direktnachricht an diese Discord-Nutzer-ID (Ziel „Direktnachricht“) */
  userId: Id.or(z.literal("")).default(""),
  key: z.enum(MESSAGE_KEYS),
  config: MessagesInput.shape.messages.shape["mission.intro"]
});
const test_post = defineEventHandler(async (event) => {
  await requireSuperuser(event);
  const raw = await readBody(event);
  const rt = await useDiscordRuntime();
  return runService(async () => {
    var _a;
    const body = parseMessageInput(Body, raw);
    if (!body.channelId && !body.userId) throw new ServiceError(body.config.delivery === "dm" ? "Bitte eine Discord-Nutzer-ID angeben." : "Bitte einen Channel w\xE4hlen.", 400);
    if (!rt.config.botToken) throw new ServiceError("Kein Bot-Token eingetragen.", 409);
    const { vars } = await sampleVars(useDb(), String((_a = useRuntimeConfig().public.siteUrl) != null ? _a : "") || getRequestURL(event).origin);
    const msg = buildMessage(body.config, { ...vars, ...MESSAGE_DEFS[body.key].sample, erwaehnung: body.userId ? "" : "@Beispiel" }, {
      dm: !!body.userId,
      pingRoleId: await settingsPingRole(useDb(), body.key) || void 0
    });
    const problems = renderedProblems(msg);
    if (problems.length) throw new ServiceError(problems.join(" "), 400);
    try {
      if (body.userId) await sendDirect(botConfigOf(rt), body.userId, msg);
      else await postMessage(botConfigOf(rt), body.channelId, msg);
    } catch (e) {
      throw new ServiceError(`Discord: ${e.message}`, 502);
    }
    return { ok: true };
  });
});

export { test_post as default };
//# sourceMappingURL=test.post.mjs.map
