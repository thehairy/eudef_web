import { z } from 'zod';
import { c0 as VEHICLE_ARM_MAX_LEN, c1 as VEHICLE_ARMS_MAX } from '../nitro/nitro.mjs';

const VehicleBody = {
  name: z.string().max(128),
  kind: z.string().max(16),
  crew: z.number().int().min(0).max(999).nullable(),
  passengers: z.number().int().min(0).max(999).nullable(),
  arms: z.array(z.string().max(VEHICLE_ARM_MAX_LEN)).max(VEHICLE_ARMS_MAX),
  dlcId: z.number().int().positive().nullable()
};

export { VehicleBody as V };
//# sourceMappingURL=vehicle-body.mjs.map
