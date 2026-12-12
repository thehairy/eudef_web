import { F as ServiceError, G as createError, r as requireMember, H as getRouterParam, I as requireAuth } from '../nitro/nitro.mjs';

function actorOf(auth) {
  return { id: auth.memberId, callsign: auth.card.callsign };
}
async function runService(fn) {
  var _a;
  try {
    return await fn();
  } catch (e) {
    if (e instanceof ServiceError) {
      throw createError({ statusCode: e.status, message: e.message, data: { message: e.message, confirm: (_a = e.confirm) != null ? _a : null } });
    }
    throw e;
  }
}
function idParam(event, name = "id") {
  const id = Number(getRouterParam(event, name));
  if (!Number.isInteger(id) || id <= 0) throw createError({ statusCode: 404, statusMessage: "Nicht gefunden" });
  return id;
}
async function requireSuperuser(event) {
  const auth = await requireMember(event);
  if (!auth.card.isSuperuser) throw createError({ statusCode: 403, statusMessage: "Nur f\xFCr Superuser" });
  return auth;
}
function viewerOf(auth) {
  return { id: auth.memberId, callsign: auth.card.callsign, permissions: auth.permissions, isSuperuser: auth.card.isSuperuser };
}
async function requireViewAsOperator(event) {
  const auth = await requireAuth(event);
  if (auth.viewAs) return { auth, viewer: { id: auth.viewAs.viewerId, callsign: auth.viewAs.viewerCallsign, isSuperuser: true } };
  const su = await requireSuperuser(event);
  return { auth, viewer: { ...actorOf(su), isSuperuser: true } };
}

export { actorOf as a, requireSuperuser as b, requireViewAsOperator as c, idParam as i, runService as r, viewerOf as v };
//# sourceMappingURL=service.mjs.map
