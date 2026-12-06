import { d as defineEventHandler } from '../../nitro/nitro.mjs';
import { r as requireMember, c as confirmedDiscordLink, a as activeSessions, l as loginHistory, b as loadSettings } from '../../_/auth.mjs';
import { u as useDb } from '../../_/db.mjs';
import { m as myDeletionState } from '../../_/privacy.mjs';
import 'unhead/server';
import '../../_/vue.mjs';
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
import '../../_/member-admin.mjs';
import '../../_/people.mjs';
import '../../_/privacy2.mjs';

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
