import { d as defineEventHandler, r as requireMember, u as useDb, g as confirmedDiscordLink, h as activeSessions, l as loginHistory, i as loadSettings, m as myDeletionState } from '../../nitro/nitro.mjs';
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

const index_get = defineEventHandler(async (event) => {
  const auth = await requireMember(event, ["member", "discharged"]);
  const db = useDb();
  const [link, sessions, logins, settings, deletion] = await Promise.all([
    confirmedDiscordLink(db, auth.memberId),
    activeSessions(db, auth.discordId),
    loginHistory(db, auth.memberId),
    loadSettings(db, auth.memberId),
    myDeletionState(db, auth.memberId)
  ]);
  return {
    discord: link && { id: link.discordId, name: link.name, since: link.since },
    sessions: sessions.map(({ idHash, ...rest }) => ({ ...rest, current: idHash === auth.session.idHash })),
    logins,
    settings,
    deletion
  };
});

export { index_get as default };
//# sourceMappingURL=index.get.mjs.map
