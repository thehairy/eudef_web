import { d as defineEventHandler, Y as requirePermission, X as setHeader, u as useDb, dn as useStatusEnv, dm as ensureLegacyGameserver, dp as listGameservers, gA as STATUS_SERVICE_LABEL, ds as gameserverKey, gB as STATUS_SERVICES, dr as loadStatusSettings, R as loadTsConfig, E as useTsEnv, U as missingConnection, gC as loadSkilltree } from '../../../nitro/nitro.mjs';
import { s as statusPage } from '../../../_/views.mjs';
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
import 'zod';
import 'web-push';
import 'node:tls';
import 'node:net';
import 'node:dgram';
import 'node:url';
import '@iconify/utils';
import 'consola';

const index_get = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "status.manage");
  setHeader(event, "cache-control", "no-store");
  const db = useDb();
  const env = useStatusEnv();
  await ensureLegacyGameserver(db, env);
  const page = await statusPage(db, "manager", { memberId: auth.memberId });
  const servers = (await listGameservers(db)).filter((x) => !x.disabled);
  const serviceOptions = [
    { key: "teamspeak", label: STATUS_SERVICE_LABEL.teamspeak },
    ...servers.map((x) => ({ key: gameserverKey(x.id), label: x.name })),
    ...STATUS_SERVICES.filter((k) => k !== "teamspeak").map((k) => ({ key: k, label: STATUS_SERVICE_LABEL[k] }))
  ];
  if (!auth.card.isSuperuser) return { page, serviceOptions, superuser: false, settings: null, defaults: null };
  const settings = await loadStatusSettings(db);
  const ts = await loadTsConfig(db, useTsEnv());
  return {
    page,
    serviceOptions,
    superuser: true,
    settings,
    defaults: {
      /** Anzahl Server mit „Status prüfen“ */
      gameservers: servers.filter((x) => x.statusCheck).length,
      skilltreeUrl: (await loadSkilltree(db, { defaultUrl: env.skilltreeUrl, secretKey: "" })).url,
      teamspeak: ts.enabled && !missingConnection(ts) ? `${ts.host}:${ts.queryPort}` : ""
    }
  };
});

export { index_get as default };
//# sourceMappingURL=index26.get.mjs.map
