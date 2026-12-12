import { F as ServiceError, fK as requestOf, g5 as unlockedOf, g6 as withdrawRequestGift, fN as addEntry, fJ as shopNotify, g7 as OWNED_STATUSES, cd as shopPurchaseItem, fP as formatCredits, fy as removeItem, ce as shopRequest, fS as logPurchase, d as defineEventHandler, Y as requirePermission, a as readValidatedBody, u as useDb } from '../../../../../../nitro/nitro.mjs';
import { r as runService, i as idParam } from '../../../../../../_/service.mjs';
import { z } from 'zod';
import { r as requestActorOf } from '../../../../../../_/shop-request-body.mjs';
import { and, eq, inArray, sql, isNotNull, isNull } from 'drizzle-orm';
import 'unhead/server';
import '../../../../../../_/vue.mjs';
import 'unhead/legacy';
import 'unhead/plugins';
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

const ITEM_STATE_ACTIONS = ["disable", "enable", "remove"];
const LIBRARY = "/portal/bibliothek?reiter=items";
const affected = (res) => res[0].affectedRows;
async function setUnlockedItemState(db, actor, id, input, now = /* @__PURE__ */ new Date()) {
  var _a, _b, _c;
  if (!actor.isSuperuser && !actor.permissions.includes("shop.custom")) throw new ServiceError("Fehlende Berechtigung", 403);
  const r = await requestOf(db, id);
  if (r.kind !== "custom" || r.status !== "done") throw new ServiceError("Das geht nur bei freigeschalteten individuellen Items.", 409);
  const reason = ((_a = input.reason) != null ? _a : "").trim().slice(0, 500);
  const needReason = () => {
    if (reason.length < 3) throw new ServiceError("Bitte einen Grund angeben.", 400);
  };
  const me = { authorId: actor.id, role: "provider" };
  const t = `\u201E${r.title}\u201C`;
  const u = await unlockedOf(db, r);
  if (!u.item) {
    if (((_b = u.gift) == null ? void 0 : _b.status) !== "open") throw new ServiceError("Zu dieser Anfrage gibt es kein Item (mehr).", 409);
    if (input.action !== "remove") throw new ServiceError("Das Geschenk ist noch nicht angenommen; es l\xE4sst sich nur l\xF6schen.", 409);
    needReason();
    await withdrawRequestGift(db, actor.id, u.gift.id, `Grund: ${reason}`, now);
    await addEntry(db, r.id, { ...me, kind: "remove", text: `Gel\xF6scht, bevor das Geschenk angenommen war: ${reason}. Die vorgemerkten Credits sind wieder frei.` }, now);
    await shopNotify(db, [r.memberId], { title: "Individuelles Item gel\xF6scht", body: `${t} wurde gel\xF6scht und als Geschenk zur\xFCckgezogen. Die vorgemerkten Credits sind wieder frei. Grund: ${reason}`, link: "/portal/bibliothek?reiter=geschenke" }, now);
    return { ok: true, refund: 0 };
  }
  const it = u.item;
  if (!OWNED_STATUSES.includes(it.status)) throw new ServiceError("Das Item ist schon gel\xF6scht bzw. beendet.", 409);
  const people = [.../* @__PURE__ */ new Set([it.memberId, r.memberId])];
  const owned = and(eq(shopPurchaseItem.id, it.id), inArray(shopPurchaseItem.status, [...OWNED_STATUSES]));
  switch (input.action) {
    case "disable": {
      if (it.disabledAt) throw new ServiceError("Das Item ist schon deaktiviert.", 409);
      needReason();
      const res = await db.update(shopPurchaseItem).set({ disabledAt: now, disabledNote: reason }).where(and(owned, isNull(shopPurchaseItem.disabledAt)));
      if (!affected(res)) throw new ServiceError("Das Item hat sich gerade ge\xE4ndert. Bitte neu laden.", 409);
      await addEntry(db, r.id, { ...me, kind: "disable", text: `Deaktiviert: ${reason}` }, now);
      await logPurchase(db, { memberId: it.memberId, purchaseId: it.purchaseId, itemId: it.id, action: "item.disabled", actorId: actor.id, note: `Individuelles Item deaktiviert: ${r.title} (${reason})`, data: { requestId: r.id } }, now);
      await shopNotify(db, people, { title: "Individuelles Item deaktiviert", body: `${t} ist deaktiviert und nach dem n\xE4chsten Abgleich nicht mehr im Arsenal. Grund: ${reason}`, link: LIBRARY }, now);
      return { ok: true, refund: 0 };
    }
    case "enable": {
      if (!it.disabledAt) throw new ServiceError("Das Item ist nicht deaktiviert.", 409);
      const res = await db.update(shopPurchaseItem).set({ disabledAt: null, disabledNote: "" }).where(and(owned, isNotNull(shopPurchaseItem.disabledAt)));
      if (!affected(res)) throw new ServiceError("Das Item hat sich gerade ge\xE4ndert. Bitte neu laden.", 409);
      await addEntry(db, r.id, { ...me, kind: "enable", text: reason ? `Wieder aktiv: ${reason}` : "Wieder aktiv." }, now);
      await logPurchase(db, { memberId: it.memberId, purchaseId: it.purchaseId, itemId: it.id, action: "item.enabled", actorId: actor.id, note: `Individuelles Item wieder aktiv: ${r.title}${reason ? ` (${reason})` : ""}`, data: { requestId: r.id } }, now);
      await shopNotify(db, people, { title: "Individuelles Item wieder aktiv", body: `${t} ist wieder aktiv, im Spiel nach dem n\xE4chsten Abgleich.${reason ? ` ${reason}` : ""}`, link: LIBRARY }, now);
      return { ok: true, refund: 0 };
    }
    case "remove": {
      needReason();
      const max = Math.max(0, it.price - it.refunded);
      const amount = Math.trunc((_c = input.refund) != null ? _c : 0);
      if (amount < 0 || amount > max) throw new ServiceError(`H\xF6chstens ${formatCredits(max)} Credits erstatten (gezahlter Preis).`, 400);
      const { refund } = await removeItem(db, actor, it.id, { amount, reason, refundTo: r.memberId }, now);
      if (refund) await db.update(shopRequest).set({ refunded: sql`${shopRequest.refunded} + ${refund}` }).where(eq(shopRequest.id, r.id));
      const paid = refund ? ` ${formatCredits(refund)} Credits erstattet.` : "";
      await addEntry(db, r.id, { ...me, kind: "remove", text: `Gel\xF6scht: ${reason}.${paid}`, price: refund || null }, now);
      if (r.memberId !== it.memberId) {
        await shopNotify(db, [r.memberId], { title: "Individuelles Item gel\xF6scht", body: `${t} (dein Geschenk) wurde gel\xF6scht.${paid} Grund: ${reason}`, link: "/portal/bibliothek?reiter=anfragen" }, now);
      }
      return { ok: true, refund };
    }
  }
}

const Body = z.object({
  action: z.enum(ITEM_STATE_ACTIONS),
  reason: z.string().max(500).optional(),
  refund: z.number().int().min(0).max(1e6).optional()
});
const itemState_post = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "shop.custom");
  const body = await readValidatedBody(event, Body.parse);
  return runService(() => setUnlockedItemState(useDb(), requestActorOf(auth), idParam(event), body));
});

export { itemState_post as default };
//# sourceMappingURL=item-state.post.mjs.map
