import { U as defineTask } from '../nitro/nitro.mjs';
import { r as runDueJobs, u as useJobContext } from '../_/jobs.mjs';
import 'unhead/server';
import '../_/vue.mjs';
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
import '../_/db.mjs';
import 'drizzle-orm/mysql2';
import 'mysql2/promise';
import 'drizzle-orm';
import 'drizzle-orm/mysql-core';
import '../_/auth.mjs';
import '../_/interviews.mjs';
import '../_/member-admin.mjs';
import '../_/people.mjs';
import '../_/mission-actions.mjs';
import '../_/aar.mjs';
import '../_/rank-times.mjs';
import '../_/records.mjs';
import '../_/unlock.mjs';
import '../_/briefing.mjs';
import '../_/privacy.mjs';
import '../_/privacy2.mjs';

const tick = defineTask({
  meta: { name: "jobs:tick", description: "F\xE4llige Hintergrund-Jobs ausf\xFChren" },
  async run() {
    return { result: await runDueJobs(useJobContext()) };
  }
});

export { tick as default };
//# sourceMappingURL=tick.mjs.map
