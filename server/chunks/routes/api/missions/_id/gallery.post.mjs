import { d as defineEventHandler, r as requireMember, a as readValidatedBody, ob as uploadImage, u as useDb, lF as GALLERY_IMAGE } from '../../../../nitro/nitro.mjs';
import { r as runService, v as viewerOf, i as idParam } from '../../../../_/service.mjs';
import { z } from 'zod';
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
import 'web-push';
import 'node:tls';
import 'node:net';
import 'node:dgram';
import 'node:url';
import '@iconify/utils';
import 'consola';

const b64 = (bytes) => z.string().min(1).max(Math.ceil(bytes * 4 / 3) + 16);
const Body = z.object({
  title: z.string().max(GALLERY_IMAGE.titleMax).default(""),
  phase: z.string().max(64).default(""),
  tags: z.array(z.number().int().positive()).max(60).default([]),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  large: b64(GALLERY_IMAGE.maxLargeBytes),
  thumb: b64(GALLERY_IMAGE.maxThumbBytes)
});
const gallery_post = defineEventHandler(async (event) => {
  const auth = await requireMember(event);
  const body = await readValidatedBody(event, Body.parse);
  return runService(() => uploadImage(useDb(), viewerOf(auth), idParam(event), body));
});

export { gallery_post as default };
//# sourceMappingURL=gallery.post.mjs.map
