import { d as defineEventHandler, a as readValidatedBody, u as useDb } from '../../../../nitro/nitro.mjs';
import { b as requireSuperuser, i as idParam, r as runService, a as actorOf } from '../../../../_/service.mjs';
import { D as DonationBody } from '../../../../_/donation-body.mjs';
import { s as saveDonation } from '../../../../_/donations.mjs';
import 'unhead/server';
import '../../../../_/vue.mjs';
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

const _id__patch = defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event);
  const id = idParam(event);
  const body = await readValidatedBody(event, DonationBody.parse);
  return runService(() => saveDonation(useDb(), actorOf(auth), id, body));
});

export { _id__patch as default };
//# sourceMappingURL=_id_.patch.mjs.map
