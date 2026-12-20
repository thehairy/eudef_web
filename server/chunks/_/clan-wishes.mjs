import { cD as clanWish, cE as normalizeClanWishSettings, V as setting, cF as CLAN_WISH_SETTING, L as auditLog, cG as clanWishVote, cH as clanWishComment, am as member, cI as CLAN_WISH_STATUS_LABEL, cJ as clanWishEditable, cK as clanWishAuthorLabel, F as ServiceError, cL as submitWish, cM as notifyMembers, cN as CLAN_WISH, cO as clanWishTextError, cP as siteUrlFromEnv, cQ as isClanWishFinal, cR as clanWishRecipients, cS as clanWishNotice, cp as loadStoredSettings, cq as messageConfig, cT as enqueuePost, cU as buildMessage } from '../nitro/nitro.mjs';
import { desc, count, and, eq, gte, sql, inArray, asc } from 'drizzle-orm';

const canManageClanWishes = (v) => Boolean(v.isSuperuser) || v.permissions.includes("wishes.clan");
const DAY = 864e5;
async function audit(db, actorId, action, wishId, data) {
  await db.insert(auditLog).values({ actorId, action, entity: "clan_wish", entityId: String(wishId), data });
}
async function loadClanWishSettings(db) {
  const [row] = await db.select({ value: setting.value }).from(setting).where(eq(setting.key, CLAN_WISH_SETTING)).limit(1);
  return normalizeClanWishSettings(row == null ? void 0 : row.value);
}
async function saveClanWishSettings(db, actor, input) {
  const value = normalizeClanWishSettings(input);
  await db.insert(setting).values({ key: CLAN_WISH_SETTING, value, updatedById: actor.id }).onDuplicateKeyUpdate({ set: { value, updatedById: actor.id } });
  await db.insert(auditLog).values({ actorId: actor.id, action: "clanWish.settings", entity: "setting", entityId: CLAN_WISH_SETTING, data: { ...value } });
  return value;
}
async function rowsToViews(db, viewer, rows) {
  if (!rows.length) return [];
  const ids = rows.map((r) => r.id);
  const manage = canManageClanWishes(viewer);
  const memberIds = /* @__PURE__ */ new Set();
  for (const r of rows) {
    if (r.authorId) memberIds.add(r.authorId);
    if (r.answeredById) memberIds.add(r.answeredById);
  }
  const [votes, mine, comments] = await Promise.all([
    db.select({ wishId: clanWishVote.wishId, n: count() }).from(clanWishVote).where(inArray(clanWishVote.wishId, ids)).groupBy(clanWishVote.wishId),
    db.select({ wishId: clanWishVote.wishId }).from(clanWishVote).where(and(inArray(clanWishVote.wishId, ids), eq(clanWishVote.memberId, viewer.id))),
    db.select().from(clanWishComment).where(inArray(clanWishComment.wishId, ids)).orderBy(asc(clanWishComment.createdAt), asc(clanWishComment.id))
  ]);
  for (const c of comments) if (c.authorId) memberIds.add(c.authorId);
  const names = /* @__PURE__ */ new Map();
  if (memberIds.size) {
    const people = await db.select({ id: member.id, callsign: member.callsign }).from(member).where(inArray(member.id, [...memberIds]));
    for (const p of people) names.set(p.id, p.callsign);
  }
  const voteOf = new Map(votes.map((v) => [v.wishId, Number(v.n)]));
  const votedSet = new Set(mine.map((v) => v.wishId));
  const nameOf = (id) => {
    var _a;
    return id ? (_a = names.get(id)) != null ? _a : null : null;
  };
  return rows.map((r) => {
    var _a, _b, _c, _d, _e, _f;
    return {
      id: r.id,
      topic: r.topic,
      text: r.text,
      status: r.status,
      statusLabel: CLAN_WISH_STATUS_LABEL[r.status],
      author: clanWishAuthorLabel({ anonymous: r.anonymous, authorName: nameOf(r.authorId) }, manage || r.authorId === viewer.id),
      anonymous: r.anonymous,
      mine: r.authorId === viewer.id,
      createdAt: r.createdAt.toISOString(),
      editedAt: (_b = (_a = r.editedAt) == null ? void 0 : _a.toISOString()) != null ? _b : null,
      votes: (_c = voteOf.get(r.id)) != null ? _c : 0,
      voted: votedSet.has(r.id),
      answer: r.answer,
      answeredBy: r.answeredAt ? (_d = nameOf(r.answeredById)) != null ? _d : "Leitung" : null,
      answeredAt: (_f = (_e = r.answeredAt) == null ? void 0 : _e.toISOString()) != null ? _f : null,
      hidden: r.hidden,
      hiddenReason: r.hidden && (manage || r.authorId === viewer.id) ? r.hiddenReason : "",
      mergedIntoId: r.mergedIntoId,
      ticketKey: r.ticketKey,
      editable: r.authorId === viewer.id && clanWishEditable(r),
      comments: comments.filter((c) => c.wishId === r.id).map((c) => {
        var _a2;
        return {
          id: c.id,
          author: (_a2 = nameOf(c.authorId)) != null ? _a2 : "Ehemaliges Mitglied",
          mine: c.authorId === viewer.id,
          text: c.text,
          createdAt: c.createdAt.toISOString()
        };
      })
    };
  });
}
async function clanWishWall(db, viewer) {
  var _a;
  const manage = canManageClanWishes(viewer);
  const [settings, rows] = await Promise.all([
    loadClanWishSettings(db),
    db.select().from(clanWish).orderBy(desc(clanWish.createdAt)).limit(1e3)
  ]);
  const visible = rows.filter((r) => !r.hidden || manage || r.authorId === viewer.id);
  const since = new Date(Date.now() - DAY);
  const [today] = await db.select({ n: count() }).from(clanWish).where(and(eq(clanWish.authorId, viewer.id), gte(clanWish.createdAt, since)));
  return {
    wishes: await rowsToViews(db, viewer, visible),
    settings: { comments: settings.comments, anonymous: settings.anonymous, perDay: settings.perDay, topics: settings.topics },
    canManage: manage,
    left: Math.max(0, settings.perDay - Number((_a = today == null ? void 0 : today.n) != null ? _a : 0))
  };
}
async function clanWishTop(db, viewer, limit = 3) {
  var _a, _b, _c, _d, _e, _f;
  const votes = sql`(select count(*) from ${clanWishVote} where ${clanWishVote.wishId} = ${clanWish.id})`;
  const rows = await db.select().from(clanWish).where(and(inArray(clanWish.status, ["new", "talk", "plan"]), eq(clanWish.hidden, false))).orderBy(desc(votes), desc(clanWish.createdAt)).limit(limit);
  const [views, open, settings, today, answered] = await Promise.all([
    rowsToViews(db, viewer, rows),
    db.select({ n: count() }).from(clanWish).where(and(inArray(clanWish.status, ["new", "talk", "plan"]), eq(clanWish.hidden, false))),
    loadClanWishSettings(db),
    db.select({ n: count() }).from(clanWish).where(and(eq(clanWish.authorId, viewer.id), gte(clanWish.createdAt, new Date(Date.now() - DAY)))),
    db.select({ n: count() }).from(clanWish).where(and(eq(clanWish.authorId, viewer.id), gte(clanWish.answeredAt, new Date(Date.now() - 14 * DAY))))
  ]);
  return {
    wishes: views.map((v) => ({ id: v.id, text: v.text, votes: v.votes, voted: v.voted, mine: v.mine, status: v.status, statusLabel: v.statusLabel })),
    open: Number((_b = (_a = open[0]) == null ? void 0 : _a.n) != null ? _b : 0),
    topics: settings.topics,
    anonymous: settings.anonymous,
    left: Math.max(0, settings.perDay - Number((_d = (_c = today[0]) == null ? void 0 : _c.n) != null ? _d : 0)),
    /** eigene Wünsche mit Antwort der Leitung in den letzten 14 Tagen */
    answered: Number((_f = (_e = answered[0]) == null ? void 0 : _e.n) != null ? _f : 0)
  };
}
async function clanWishAdmin(db, viewer) {
  const [settings, rows] = await Promise.all([
    loadClanWishSettings(db),
    db.select().from(clanWish).orderBy(desc(clanWish.createdAt)).limit(2e3)
  ]);
  return { settings, wishes: await rowsToViews(db, viewer, rows) };
}
async function loadWish(db, id) {
  const [row] = await db.select().from(clanWish).where(eq(clanWish.id, id)).limit(1);
  if (!row) throw new ServiceError("Wunsch nicht gefunden.", 404);
  return row;
}
function checkTopic(settings, topic) {
  if (!topic) return "";
  if (!settings.topics.some((t) => t.id === topic)) throw new ServiceError("Dieses Thema gibt es nicht mehr.", 400);
  return topic;
}
async function createClanWish(db, actor, input, now = /* @__PURE__ */ new Date(), siteUrl = siteUrlFromEnv()) {
  var _a, _b, _c, _d;
  const settings = await loadClanWishSettings(db);
  const text = input.text.trim();
  const err = clanWishTextError(text);
  if (err) throw new ServiceError(err, 400);
  const topic = checkTopic(settings, (_a = input.topic) != null ? _a : "");
  const anonymous = Boolean(input.anonymous) && settings.anonymous;
  const [today] = await db.select({ n: count() }).from(clanWish).where(and(eq(clanWish.authorId, actor.id), gte(clanWish.createdAt, new Date(now.getTime() - DAY))));
  if (Number((_b = today == null ? void 0 : today.n) != null ? _b : 0) >= settings.perDay) throw new ServiceError(`Du hast in den letzten 24 Stunden schon ${settings.perDay} W\xFCnsche geschrieben. Sp\xE4ter wieder.`, 429);
  const [res] = await db.insert(clanWish).values({ authorId: actor.id, topic, text, anonymous, createdAt: now });
  const id = res.insertId;
  await postToDiscord(db, { id, text, topic: (_d = (_c = settings.topics.find((t) => t.id === topic)) == null ? void 0 : _c.name) != null ? _d : "", author: anonymous ? "Anonym" : actor.callsign }, siteUrl, now);
  return { id };
}
async function postToDiscord(db, w, siteUrl, now) {
  try {
    const [discord, tpl] = await Promise.all([loadStoredSettings(db), messageConfig(db, "portal.clanWish")]);
    if (!discord.enabled || !tpl || !tpl.channelId) return;
    const base = siteUrl.replace(/\/+$/, "");
    const vars = { text: w.text, thema: w.topic ? ` \xB7 ${w.topic}` : "", von: w.author, link: base ? `${base}/portal/wunschwand#wunsch-${w.id}` : "" };
    await enqueuePost(db, { target: "channel", channelId: tpl.channelId, message: buildMessage(tpl, vars) }, now);
  } catch (e) {
    console.warn("[wunschwand] Discord-Post nicht eingereiht:", e instanceof Error ? e.message : e);
  }
}
async function clanWishAction(db, viewer, id, a, now = /* @__PURE__ */ new Date()) {
  var _a, _b;
  const w = await loadWish(db, id);
  const manage = canManageClanWishes(viewer);
  const own = w.authorId === viewer.id;
  const needManage = () => {
    if (!manage) throw new ServiceError("Nur wer die Wunschwand verwaltet.", 403);
  };
  if (w.hidden && !manage && !own) throw new ServiceError("Wunsch nicht gefunden.", 404);
  const settings = await loadClanWishSettings(db);
  switch (a.action) {
    case "vote": {
      if (own) throw new ServiceError("Eigene W\xFCnsche kannst du nicht unterst\xFCtzen.", 400);
      if (w.status === "merged" || w.hidden) throw new ServiceError("Dieser Wunsch nimmt keine Stimmen mehr an.", 409);
      if (a.on) await db.insert(clanWishVote).values({ wishId: id, memberId: viewer.id, at: now }).onDuplicateKeyUpdate({ set: { at: sql`${clanWishVote.at}` } });
      else await db.delete(clanWishVote).where(and(eq(clanWishVote.wishId, id), eq(clanWishVote.memberId, viewer.id)));
      return { ok: true };
    }
    case "comment": {
      if (!settings.comments) throw new ServiceError("Kommentare sind ausgeschaltet.", 409);
      if (w.status === "merged") throw new ServiceError("Kommentiere bitte beim zusammengef\xFChrten Wunsch.", 409);
      const text = a.text.trim();
      if (!text) throw new ServiceError("Kommentar ist leer.", 400);
      if (text.length > CLAN_WISH.commentMax) throw new ServiceError(`H\xF6chstens ${CLAN_WISH.commentMax} Zeichen.`, 400);
      await db.insert(clanWishComment).values({ wishId: id, authorId: viewer.id, text, createdAt: now });
      return { ok: true };
    }
    case "deleteComment": {
      const [c] = await db.select().from(clanWishComment).where(and(eq(clanWishComment.id, a.commentId), eq(clanWishComment.wishId, id))).limit(1);
      if (!c) throw new ServiceError("Kommentar nicht gefunden.", 404);
      if (c.authorId !== viewer.id) needManage();
      await db.delete(clanWishComment).where(eq(clanWishComment.id, c.id));
      if (c.authorId !== viewer.id) await audit(db, viewer.id, "clanWish.comment.delete", id, { text: c.text });
      return { ok: true };
    }
    case "edit": {
      if (!own) throw new ServiceError("Nur eigene W\xFCnsche lassen sich bearbeiten.", 403);
      if (!clanWishEditable(w)) throw new ServiceError("Die Leitung hat den Wunsch schon aufgenommen; \xE4ndern geht nicht mehr. Schreib einen Kommentar.", 409);
      const text = a.text.trim();
      const err = clanWishTextError(text);
      if (err) throw new ServiceError(err, 400);
      const topic = checkTopic(settings, (_a = a.topic) != null ? _a : w.topic);
      await db.update(clanWish).set({ text, topic, anonymous: a.anonymous === void 0 ? w.anonymous : a.anonymous && settings.anonymous, editedAt: now }).where(eq(clanWish.id, id));
      return { ok: true };
    }
    case "delete": {
      if (!own) needManage();
      else if (!clanWishEditable(w) && !manage) throw new ServiceError("Die Leitung hat den Wunsch schon aufgenommen; l\xF6schen geht nicht mehr.", 409);
      await db.update(clanWish).set({ mergedIntoId: null }).where(eq(clanWish.mergedIntoId, id));
      await db.delete(clanWish).where(eq(clanWish.id, id));
      if (!own) await audit(db, viewer.id, "clanWish.delete", id, { text: w.text });
      return { ok: true };
    }
    case "manage": {
      needManage();
      if (a.status === "ticket" || a.status === "merged") throw new ServiceError("Daf\xFCr gibt es eigene Aktionen.", 400);
      const answer = a.answer.trim();
      if (answer.length > CLAN_WISH.answerMax) throw new ServiceError(`Antwort h\xF6chstens ${CLAN_WISH.answerMax} Zeichen.`, 400);
      const statusChanged = a.status !== w.status;
      const answerChanged = answer !== w.answer;
      if (!statusChanged && !answerChanged) return { ok: true, notified: 0 };
      await db.update(clanWish).set({
        status: a.status,
        ...statusChanged ? { statusChangedAt: now } : {},
        ...answerChanged ? { answer, answeredById: answer ? viewer.id : null, answeredAt: answer ? now : null } : {}
      }).where(eq(clanWish.id, id));
      await audit(db, viewer.id, "clanWish.manage", id, { status: a.status, answer });
      const notified = await notifyChange(db, viewer, w, { status: a.status, statusChanged, answer, answerChanged }, now);
      return { ok: true, notified };
    }
    case "hide": {
      needManage();
      const reason = a.reason.trim().slice(0, CLAN_WISH.reasonMax);
      if (!reason) throw new ServiceError("Bitte einen Grund angeben; die Person sieht ihn.", 400);
      await db.update(clanWish).set({ hidden: true, hiddenReason: reason }).where(eq(clanWish.id, id));
      await audit(db, viewer.id, "clanWish.hide", id, { reason });
      if (w.authorId && w.authorId !== viewer.id) {
        await notifyMembers(db, [w.authorId], { title: "Dein Wunsch wurde ausgeblendet", body: `\u201E${short(w.text)}\u201C
Grund: ${reason}`, link: `/portal/wunschwand#wunsch-${id}` }, now);
      }
      return { ok: true };
    }
    case "unhide": {
      needManage();
      await db.update(clanWish).set({ hidden: false, hiddenReason: "" }).where(eq(clanWish.id, id));
      await audit(db, viewer.id, "clanWish.unhide", id, {});
      return { ok: true };
    }
    case "merge": {
      needManage();
      if (a.intoId === id) throw new ServiceError("Ein Wunsch l\xE4sst sich nicht mit sich selbst zusammenf\xFChren.", 400);
      const target = await loadWish(db, a.intoId);
      if (target.status === "merged") throw new ServiceError("Der Ziel-Wunsch ist selbst schon zusammengef\xFChrt.", 409);
      await db.transaction(async (tx) => {
        const voters = await tx.select({ memberId: clanWishVote.memberId }).from(clanWishVote).where(eq(clanWishVote.wishId, id));
        const carry = new Set(voters.map((v) => v.memberId));
        if (w.authorId) carry.add(w.authorId);
        if (target.authorId) carry.delete(target.authorId);
        if (carry.size) {
          await tx.insert(clanWishVote).values([...carry].map((memberId) => ({ wishId: target.id, memberId, at: now }))).onDuplicateKeyUpdate({ set: { at: sql`${clanWishVote.at}` } });
        }
        await tx.delete(clanWishVote).where(eq(clanWishVote.wishId, id));
        await tx.update(clanWishComment).set({ wishId: target.id }).where(eq(clanWishComment.wishId, id));
        await tx.update(clanWish).set({ status: "merged", statusChangedAt: now, mergedIntoId: target.id }).where(eq(clanWish.id, id));
      });
      await audit(db, viewer.id, "clanWish.merge", id, { into: target.id });
      if (w.authorId && w.authorId !== viewer.id) {
        await notifyMembers(db, [w.authorId], {
          title: "Dein Wunsch wurde zusammengef\xFChrt",
          body: `\u201E${short(w.text)}\u201C gab es schon \xE4hnlich. Deine Stimme z\xE4hlt jetzt dort: \u201E${short(target.text)}\u201C.`,
          link: `/portal/wunschwand#wunsch-${target.id}`
        }, now);
      }
      return { ok: true };
    }
    case "ticket": {
      needManage();
      if (w.ticketKey) throw new ServiceError(`Schon als ${w.ticketKey} \xFCbernommen.`, 409);
      let author = { id: viewer.id, callsign: viewer.callsign };
      if (w.authorId) {
        const [m] = await db.select({ id: member.id, callsign: member.callsign }).from(member).where(eq(member.id, w.authorId)).limit(1);
        if (m) author = m;
      }
      const title = w.text.length > 80 ? `${w.text.slice(0, 77)}\u2026` : w.text;
      const body = [w.text, "", `Von der Wunschwand \xFCbernommen (Wunsch #${id}).`, ((_b = a.note) == null ? void 0 : _b.trim()) ? `Notiz der Leitung: ${a.note.trim()}` : ""].filter((x) => x !== "").join("\n");
      const created = await submitWish(db, author, { kind: "wish", title: title.length >= 3 ? title : `Wunsch #${id}`, body, page: "/portal/wunschwand" }, now, { fromSystem: true });
      const answer = w.answer || `Das betrifft das Portal. Wir haben es als Ticket ${created.key} \xFCbernommen; den Stand siehst du unter Feedback & W\xFCnsche.`;
      await db.update(clanWish).set({ status: "ticket", statusChangedAt: now, ticketKey: created.key, answer, answeredById: viewer.id, answeredAt: now }).where(eq(clanWish.id, id));
      await audit(db, viewer.id, "clanWish.ticket", id, { ticket: created.key });
      const notified = await notifyChange(db, viewer, w, { status: "ticket", statusChanged: true, answer, answerChanged: answer !== w.answer }, now);
      return { ok: true, ticketKey: created.key, notified };
    }
  }
}
const short = (t) => t.length > 80 ? `${t.slice(0, 77)}\u2026` : t;
async function notifyChange(db, viewer, w, ch, now) {
  const voters = isClanWishFinal(ch.status) ? (await db.select({ memberId: clanWishVote.memberId }).from(clanWishVote).where(eq(clanWishVote.wishId, w.id))).map((v) => v.memberId) : [];
  const ids = clanWishRecipients({ authorId: w.authorId, voterIds: voters, status: ch.status, actorId: viewer.id });
  if (!ids.length) return 0;
  const base = { status: ch.status, statusChanged: ch.statusChanged, answer: ch.answer, answerChanged: ch.answerChanged, text: w.text };
  const link = `/portal/wunschwand#wunsch-${w.id}`;
  const author = ids.filter((i) => i === w.authorId);
  const others = ids.filter((i) => i !== w.authorId);
  if (author.length) await notifyMembers(db, author, { ...clanWishNotice({ ...base, own: true }), link }, now);
  if (others.length) await notifyMembers(db, others, { ...clanWishNotice({ ...base, own: false }), link }, now);
  return ids.length;
}

export { clanWishAction as a, clanWishWall as b, clanWishAdmin as c, createClanWish as d, clanWishTop as e, saveClanWishSettings as s };
//# sourceMappingURL=clan-wishes.mjs.map
