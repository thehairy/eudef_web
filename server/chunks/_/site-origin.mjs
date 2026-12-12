import { bI as useRuntimeConfig, cO as getRequestURL } from '../nitro/nitro.mjs';

function siteOrigin(event) {
  var _a;
  const configured = String((_a = useRuntimeConfig().public.siteUrl) != null ? _a : "").trim();
  if (configured) {
    try {
      return new URL(configured).origin;
    } catch {
    }
  }
  return getRequestURL(event, { xForwardedHost: true, xForwardedProto: true }).origin;
}

export { siteOrigin as s };
//# sourceMappingURL=site-origin.mjs.map
