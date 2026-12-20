import { z } from 'zod';

const DraftDataSchema = z.object({
  details: z.object({
    type: z.enum(["main_event", "off_duty", "drill", "training"]),
    title: z.string().max(255),
    date: z.string().max(10)
  }).passthrough(),
  teamSetId: z.number().int().positive().nullable().optional(),
  groups: z.array(z.unknown()).max(40).optional(),
  limitsOverridden: z.boolean().optional(),
  limitsFree: z.boolean().optional(),
  useFixed: z.boolean().optional(),
  briefing: z.record(z.string(), z.unknown()).optional()
}).passthrough().refine((d) => JSON.stringify(d).length <= 512 * 1024, "Entwurf ist zu gro\xDF.");

export { DraftDataSchema as D };
//# sourceMappingURL=draft-schema.mjs.map
