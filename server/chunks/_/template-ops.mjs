import { G as GroupsSchema, a as GroupSchema } from './mission-schemas.mjs';
import { r as readValidatedBody, c as createError } from '../nitro/nitro.mjs';
import { u as useDb } from './db.mjs';
import { a as actorOf, r as runService } from './service.mjs';
import { z } from 'zod';
import { f as saveLimits, g as deletePreset, h as savePresetGroup, i as setStandardTeamSet, j as deleteTeamSet, k as saveTeamSet } from './mission-admin.mjs';

const TemplateOp = z.discriminatedUnion("op", [
  z.object({ op: z.literal("saveSet"), id: z.number().int().positive().nullable(), name: z.string().max(128), groups: GroupsSchema }),
  z.object({ op: z.literal("deleteSet"), id: z.number().int().positive() }),
  z.object({ op: z.literal("standard"), id: z.number().int().positive() }),
  z.object({ op: z.literal("savePreset"), group: GroupSchema }),
  z.object({ op: z.literal("deletePreset"), id: z.number().int().positive() }),
  z.object({
    op: z.literal("limits"),
    limits: z.array(z.object({
      roleIds: z.array(z.number().int().positive()).max(50),
      perRole: z.boolean(),
      scope: z.enum(["mission", "team", "gruppe", "trupp", "fuehrung"]),
      min: z.number().int().min(0).max(999).nullable(),
      max: z.number().int().min(0).max(999).nullable(),
      note: z.string().max(255)
    })).max(200)
  })
]);
async function runTemplateOp(event, auth, owner) {
  const body = await readValidatedBody(event, TemplateOp.parse);
  const db = useDb();
  const actor = actorOf(auth);
  return runService(async () => {
    switch (body.op) {
      case "saveSet":
        return saveTeamSet(db, actor, owner, { id: body.id, name: body.name, groups: body.groups });
      case "deleteSet":
        return deleteTeamSet(db, actor, owner, body.id);
      case "standard":
        if (owner !== null) throw createError({ statusCode: 403, statusMessage: "Nicht erlaubt" });
        return setStandardTeamSet(db, actor, body.id);
      case "savePreset":
        return savePresetGroup(db, actor, owner, body.group);
      case "deletePreset":
        return deletePreset(db, actor, owner, body.id);
      case "limits":
        if (owner !== null) throw createError({ statusCode: 403, statusMessage: "Nicht erlaubt" });
        return saveLimits(db, actor, body.limits);
    }
  });
}

export { runTemplateOp as r };
//# sourceMappingURL=template-ops.mjs.map
