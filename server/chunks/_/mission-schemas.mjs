import { z } from 'zod';

const Condition = z.lazy(() => z.object({ k: z.string() }).passthrough());
const SlotSchema = z.object({
  id: z.number().int().positive().optional(),
  roleId: z.number().int().positive(),
  areaId: z.number().int().positive(),
  condition: Condition.nullable(),
  squadKey: z.string().max(8),
  fixedMemberId: z.number().int().positive().nullable(),
  buddyTeam: z.number().int().min(1).max(5).nullable(),
  note: z.string().max(512),
  dlcIds: z.array(z.number().int().positive()).max(30)
});
const RadioSettingSchema = z.object({ radioId: z.number().int().positive().nullable(), value: z.string().max(32) });
const GroupRadioSchema = z.object({ sr: RadioSettingSchema.nullable(), lr: z.string().max(32).nullable(), reportsTo: z.string().max(32) });
const ListRadioSchema = z.object({
  nets: z.array(RadioSettingSchema.extend({ key: z.string().max(32), name: z.string().max(64), call: z.string().max(32) })).max(8)
});
const GroupSchema = z.object({
  id: z.number().int().positive().optional(),
  key: z.string().max(32),
  name: z.string().max(128),
  kind: z.enum(["fuehrung", "gruppe", "unterstuetzung", "trupp", "ausbildung"]),
  side: z.string().max(16),
  mode: z.enum(["on", "on_demand", "off"]),
  isOpen: z.boolean(),
  note: z.string().max(512),
  radio: GroupRadioSchema.nullable().optional(),
  squads: z.array(z.object({ key: z.string().max(8), name: z.string().max(128), note: z.string().max(512), radio: RadioSettingSchema.nullable().optional() })).max(10),
  slots: z.array(SlotSchema).max(60)
});
const GroupsSchema = z.array(GroupSchema).max(40);
const DetailsSchema = z.object({
  type: z.enum(["main_event", "off_duty", "drill", "training"]),
  title: z.string().max(255),
  date: z.string().max(10),
  start: z.string().max(5),
  end: z.string().max(5),
  up1: z.string().max(40).nullable().optional(),
  up2: z.string().max(40).nullable().optional(),
  signupOpensAt: z.string().max(40).nullable().optional(),
  mapId: z.number().int().positive().nullable(),
  mapName: z.string().max(128),
  loadoutId: z.number().int().positive().nullable(),
  modsetVersion: z.string().max(32).optional(),
  /** Arma-3-Server; null = Standard, fehlend = unverändert */
  gameServerId: z.number().int().positive().nullable().optional(),
  announceNote: z.string().max(1e3).optional(),
  reminderNote: z.string().max(1e3).optional(),
  reminder2Note: z.string().max(1e3).optional(),
  dlcIds: z.array(z.number().int().positive()).max(30),
  zeusIds: z.array(z.number().int().positive()).max(10),
  builderId: z.number().int().positive().nullable(),
  training: z.object({
    areaId: z.number().int().positive(),
    trainerId: z.number().int().positive().nullable(),
    contents: z.array(z.string().max(200)).max(50),
    /* LMS-Skills, die der Ausbilder nach dem AAR als bestanden meldet (Skilltree Phase 4) */
    skills: z.array(z.object({ projectId: z.string().min(1).max(128), skillId: z.string().min(1).max(128), name: z.string().max(256) })).max(20).optional()
  }).nullable().optional(),
  /** Eigener Ablauf des Abends; null = Standard */
  schedule: z.array(z.object({ at: z.string().max(12), title: z.string().max(30), text: z.string().max(90) })).max(8).nullable().optional()
});

export { DetailsSchema as D, GroupsSchema as G, ListRadioSchema as L, RadioSettingSchema as R, GroupSchema as a };
//# sourceMappingURL=mission-schemas.mjs.map
