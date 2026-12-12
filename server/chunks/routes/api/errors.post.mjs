import { d as defineEventHandler, l7 as getRequestHeader, l8 as ERROR_LIMITS, G as createError, l9 as readRawBody, la as BrowserReport, iA as setResponseStatus, lb as skipBrowserError, i5 as getAuth, lc as limiterKeyOfIp, i1 as requestIp, ld as admitBrowserReport, le as cleanPagePath, lf as getRequestHost, bI as useRuntimeConfig, lg as recordError, lh as uaBrief, li as errorWhere, u as useDb } from '../../nitro/nitro.mjs';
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

const errors_post = defineEventHandler(async (event) => {
  var _a, _b, _c, _d, _e, _f;
  const declared = Number((_a = getRequestHeader(event, "content-length")) != null ? _a : 0);
  if (declared > ERROR_LIMITS.bodyBytes) throw createError({ statusCode: 413, statusMessage: "Zu gro\xDF" });
  const raw = (_b = await readRawBody(event, "utf8")) != null ? _b : "";
  if (Buffer.byteLength(raw) > ERROR_LIMITS.bodyBytes) throw createError({ statusCode: 413, statusMessage: "Zu gro\xDF" });
  let json;
  try {
    json = JSON.parse(raw);
  } catch {
    throw createError({ statusCode: 400, statusMessage: "Ung\xFCltige Meldung" });
  }
  const parsed = BrowserReport.safeParse(json);
  if (!parsed.success) throw createError({ statusCode: 400, statusMessage: "Ung\xFCltige Meldung" });
  const input = parsed.data;
  setResponseStatus(event, 204);
  if (skipBrowserError(input)) return null;
  const auth = await getAuth(event).catch(() => null);
  const key = auth ? `s:${auth.session.idHash}` : limiterKeyOfIp(requestIp(event));
  const signature = `${input.message.slice(0, 200)}|${((_c = input.stack) != null ? _c : "").slice(0, 300)}`;
  const admit = admitBrowserReport(key, !auth, signature);
  if (admit === "limited") {
    setResponseStatus(event, 429);
    return null;
  }
  if (admit === "duplicate") return null;
  const page = cleanPagePath(input.page, getRequestHost(event, { xForwardedHost: true }));
  const name = input.name && !input.message.startsWith(`${input.name}:`) ? `${input.name}: ` : "";
  const buildId = String((_d = useRuntimeConfig().app.buildId) != null ? _d : "");
  await recordError(useDb(), {
    source: "browser",
    message: `${name}${input.message}`,
    stack: (_e = input.stack) != null ? _e : null,
    location: errorWhere({ source: "browser", page }),
    page,
    browser: uaBrief(getRequestHeader(event, "user-agent")),
    memberId: (_f = auth == null ? void 0 : auth.memberId) != null ? _f : null,
    staleClient: !!input.buildId && !!buildId && input.buildId !== buildId
  });
  return null;
});

export { errors_post as default };
//# sourceMappingURL=errors.post.mjs.map
