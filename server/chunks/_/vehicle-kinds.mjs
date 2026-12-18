import { H as getRouterParam, G as createError } from '../nitro/nitro.mjs';

function kindParam(event) {
  var _a;
  const k = (_a = getRouterParam(event, "key")) != null ? _a : "";
  if (!/^[a-z0-9][a-z0-9-]{0,15}$/.test(k)) throw createError({ statusCode: 404, statusMessage: "Fahrzeugart nicht gefunden" });
  return k;
}

export { kindParam as k };
//# sourceMappingURL=vehicle-kinds.mjs.map
