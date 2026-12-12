import { qV as defineTask, iz as runTick, gk as useJobContext } from '../nitro/nitro.mjs';
import 'unhead/server';
import '../_/vue.mjs';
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

const tick = defineTask({
  meta: { name: "jobs:tick", description: "F\xE4llige Hintergrund-Jobs ausf\xFChren" },
  async run() {
    return { result: await runTick(await useJobContext(), "task") };
  }
});

export { tick as default };
//# sourceMappingURL=tick.mjs.map
