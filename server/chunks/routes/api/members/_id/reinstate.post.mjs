import { d as defineEventHandler } from '../../../../nitro/nitro.mjs';
import { e as requirePermission } from '../../../../_/auth.mjs';
import { i as idParam, r as runService, v as viewerOf } from '../../../../_/service.mjs';
import { u as useDb } from '../../../../_/db.mjs';
import { S as ServiceError } from '../../../../_/member-admin.mjs';
import { o as ownDossierLocked, r as reinstateMember } from '../../../../_/records.mjs';
import 'unhead/server';
import '../../../../_/vue.mjs';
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
import '../../../../_/people.mjs';

const reinstate_post = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "person.records");
  const id = idParam(event);
  await runService(async () => {
    if (ownDossierLocked(id === auth.memberId, auth.card.isSuperuser)) throw new ServiceError("Sich selbst kann man nicht wieder aufnehmen.", 403);
    if (!await reinstateMember(useDb(), viewerOf(auth), id)) throw new ServiceError("Die Person ist nicht entlassen.", 409);
  });
  return { ok: true };
});

export { reinstate_post as default };
//# sourceMappingURL=reinstate.post.mjs.map
