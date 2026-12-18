import { d as defineEventHandler, Y as requirePermission, u as useDb, cp as loadStoredSettings, cq as messageConfig, c4 as githubConfig, c5 as loadRepoViews, ci as githubReady, cr as loadChangelogEditor } from '../../../nitro/nitro.mjs';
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
  await requirePermission(event, "changelog.edit");
  const db = useDb();
  const [discord, tpl] = await Promise.all([loadStoredSettings(db), messageConfig(db, "portal.changelog")]);
  const cfg = githubConfig(event);
  return {
    ...await loadChangelogEditor(db),
    /** Discord-Kanal unter Verbindungen → Discord eingerichtet */
    discordReady: Boolean(discord.enabled && tpl && (tpl.channelId || discord.changelog.channelId)),
    githubReady: githubReady(cfg),
    repoUrl: githubReady(cfg) ? `https://github.com/${cfg.repo}` : "",
    /** Repos mit Thema und Farbe (Chips an Verweisen und im Eingang) */
    repos: (await loadRepoViews(db, cfg)).map((r) => ({ key: r.key, theme: r.theme, color: r.color, repo: r.repo }))
  };
});

export { index_get as default };
//# sourceMappingURL=index10.get.mjs.map
