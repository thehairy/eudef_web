import { d as defineEventHandler, Y as requirePermission, X as setHeader, u as useDb, es as ensureLegacyGameserver, et as useStatusEnv, eu as listGameservers, ev as statusService, ew as loadStatusSettings, ex as gameserverKey } from '../../../nitro/nitro.mjs';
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
  await requirePermission(event, "gameserver.manage");
  setHeader(event, "cache-control", "no-store");
  const db = useDb();
  await ensureLegacyGameserver(db, useStatusEnv());
  const [servers, states, st] = await Promise.all([listGameservers(db), db.select().from(statusService), loadStatusSettings(db)]);
  return {
    /** Gameserver-Prüfung im Serverstatus überhaupt an (Verbindungen › Status) */
    checksEnabled: st.gameserver.enabled,
    servers: servers.map((x) => {
      var _a, _b, _c, _d;
      const row = states.find((r) => r.key === gameserverKey(x.id));
      return {
        id: x.id,
        name: x.name,
        host: x.host,
        gamePort: x.gamePort,
        queryPort: x.queryPort,
        password: x.password,
        note: x.note,
        isDefault: x.isDefault,
        statusCheck: x.statusCheck,
        disabled: x.disabled,
        state: (_a = row == null ? void 0 : row.state) != null ? _a : null,
        checkedAt: (_c = (_b = row == null ? void 0 : row.checkedAt) == null ? void 0 : _b.toISOString()) != null ? _c : null,
        error: (_d = row == null ? void 0 : row.error) != null ? _d : null
      };
    })
  };
});

export { index_get as default };
//# sourceMappingURL=index16.get.mjs.map
