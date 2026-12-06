import { d as defineEventHandler } from '../../../nitro/nitro.mjs';
import { y as getAuth, C as roleCheckEnabled, D as useDiscordConfig, E as loadMemberCard, r as requireMember, b as loadSettings } from '../../../_/auth.mjs';
import { u as useDb } from '../../../_/db.mjs';
import 'unhead/server';
import '../../../_/vue.mjs';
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

const me_get = defineEventHandler(async (event) => {
  var _a, _b, _c, _d, _e, _f, _g, _h;
  const auth = await getAuth(event);
  if (!auth) return { state: "anonymous" };
  const db = useDb();
  const discord = {
    id: auth.discordId,
    name: (_b = (_a = auth.discord) == null ? void 0 : _a.name) != null ? _b : "",
    onServer: (_d = (_c = auth.discord) == null ? void 0 : _c.onServer) != null ? _d : false,
    hasMemberRole: (_f = (_e = auth.discord) == null ? void 0 : _e.hasMemberRole) != null ? _f : false,
    checkedAt: (_h = (_g = auth.discord) == null ? void 0 : _g.checkedAt) != null ? _h : null,
    roleCheck: roleCheckEnabled(useDiscordConfig())
  };
  const pending = auth.state === "confirm" && auth.identity ? await loadMemberCard(db, auth.identity.memberId) : null;
  let member = null;
  let settings = null;
  if (auth.memberId !== null) {
    const m = await requireMember(event, ["member", "locked", "discharged"]);
    member = {
      id: m.card.id,
      callsign: m.card.callsign,
      rank: m.card.rank,
      career: m.card.career,
      posts: m.card.posts,
      orgUnit: m.card.orgUnit,
      isSuperuser: auth.state === "member" && m.card.isSuperuser,
      permissions: m.permissions
    };
    settings = await loadSettings(db, auth.memberId);
  }
  return {
    state: auth.state,
    discord,
    member,
    pending: pending && { callsign: pending.callsign, rank: pending.rank, rankInsignia: pending.rankInsignia, career: pending.career, posts: pending.posts },
    claim: auth.claim && { callsign: auth.claim.callsign, createdAt: auth.claim.createdAt },
    discharge: auth.state === "discharged" && member ? await loadMemberCard(db, member.id).then((c) => {
      var _a2, _b2;
      return { on: (_a2 = c == null ? void 0 : c.dischargedOn) != null ? _a2 : null, reason: (_b2 = c == null ? void 0 : c.dischargeReason) != null ? _b2 : null };
    }) : null,
    settings: settings && { accent: settings.accent, slotView: settings.slotView }
  };
});

export { me_get as default };
//# sourceMappingURL=me.get.mjs.map
