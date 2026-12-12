import { d2 as donation, aj as member, d3 as periodRange, d4 as goalProgress, d5 as suggestedFee, cm as periodLabel, d6 as periodKey, F as ServiceError, L as auditLog, d7 as donationInputError, d8 as donationDay, V as setting, d9 as DONATIONS_SETTING, da as normalizeDonationSettings, db as countedAmount, bT as loadCreditsSettings, dc as donationSettingsError, dd as syncDonationEvents, c9 as saveCreditsSettings } from '../nitro/nitro.mjs';
import { eq, and, gte, lte, desc, asc, isNotNull } from 'drizzle-orm';

async function loadDonationSettings(db) {
  const [row] = await db.select({ value: setting.value }).from(setting).where(eq(setting.key, DONATIONS_SETTING)).limit(1);
  return normalizeDonationSettings(row == null ? void 0 : row.value);
}
async function saveDonationSettings(db, actor, patch, now = /* @__PURE__ */ new Date()) {
  const before = await loadDonationSettings(db);
  const next = normalizeDonationSettings({ ...before, ...patch });
  const err = donationSettingsError(next);
  if (err) throw new ServiceError(err, 400);
  await db.insert(setting).values({ key: DONATIONS_SETTING, value: next, updatedById: actor.id }).onDuplicateKeyUpdate({ set: { value: next, updatedById: actor.id } });
  await db.insert(auditLog).values({ actorId: actor.id, action: "donations.settings", entity: "setting", entityId: DONATIONS_SETTING, data: { ...next } });
  await syncDonationBonus(db, actor, now);
  return next;
}
const counted = (r, st) => countedAmount(r.amount, r.fee, st.minAmount);
async function totalsByPeriod(db, st, fromDay) {
  var _a;
  const rows = await db.select({ amount: donation.amount, fee: donation.fee, receivedOn: donation.receivedOn }).from(donation).where(fromDay ? gte(donation.receivedOn, fromDay) : void 0);
  const out = /* @__PURE__ */ new Map();
  for (const r of rows) {
    const k = periodKey(r.receivedOn, st.goal.period);
    out.set(k, ((_a = out.get(k)) != null ? _a : 0) + counted(r, st));
  }
  return out;
}
async function syncDonationBonus(db, actor, now = /* @__PURE__ */ new Date()) {
  const [st, credits] = await Promise.all([loadDonationSettings(db), loadCreditsSettings(db)]);
  const today = donationDay(now);
  const totals = await totalsByPeriod(db, st, previousStart(today, st));
  const reached = [...totals].filter(([k, sum]) => goalProgress(st, k, sum).reached).map(([k]) => k).sort();
  const events = syncDonationEvents(credits.config.events, st, reached, today);
  if (JSON.stringify(events) === JSON.stringify(credits.config.events)) return false;
  await saveCreditsSettings(db, actor, { config: { ...credits.config, events } }, now);
  await db.insert(auditLog).values({ actorId: actor.id, action: "donations.bonus", entity: "setting", entityId: "credits", data: { reached, events: events.filter((e) => e.id.startsWith("spende-")).map((e) => e.id) } });
  return true;
}
function previousStart(today, st) {
  const cur = periodRange(periodKey(today, st.goal.period)).from;
  const d = /* @__PURE__ */ new Date(`${cur}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return periodRange(periodKey(d.toISOString().slice(0, 10), st.goal.period)).from;
}
async function goalStatus(db, st, now = /* @__PURE__ */ new Date()) {
  var _a, _b;
  const key = periodKey(donationDay(now), st.goal.period);
  const { from, to } = periodRange(key);
  const rows = await db.select({ amount: donation.amount, fee: donation.fee, named: donation.named, callsign: member.callsign }).from(donation).leftJoin(member, eq(member.id, donation.memberId)).where(and(gte(donation.receivedOn, from), lte(donation.receivedOn, to)));
  const sum = rows.reduce((a, r) => a + counted(r, st), 0);
  const donors = st.showNames ? [...new Set(rows.filter((r) => r.named && r.callsign).map((r) => r.callsign))].sort((a, b) => a.localeCompare(b, "de")) : [];
  const credits = await loadCreditsSettings(db);
  const today = donationDay(now);
  const active = (_a = credits.config.events.find((e) => e.id.startsWith("spende-") && e.from <= today && e.to >= today)) != null ? _a : null;
  const planned = (_b = credits.config.events.find((e) => e.id.startsWith("spende-") && e.from > today)) != null ? _b : null;
  return {
    ...goalProgress(st, key, sum),
    count: rows.length,
    donors,
    bonus: st.bonus.enabled ? { factor: st.bonus.factor, active: active ? { title: active.title, to: active.to } : null, planned: planned ? { title: planned.title, from: planned.from } : null } : null
  };
}
async function donationsView(db, memberId, now = /* @__PURE__ */ new Date()) {
  const st = await loadDonationSettings(db);
  const mine = await db.select().from(donation).where(eq(donation.memberId, memberId)).orderBy(desc(donation.receivedOn), desc(donation.id));
  return {
    enabled: st.enabled,
    recipient: st.recipient,
    hint: st.hint,
    buttons: st.buttons,
    places: st.places,
    minAmount: st.minAmount,
    goal: st.enabled && st.publicSum && st.goal.amount + Object.keys(st.goal.overrides).length > 0 ? await goalStatus(db, st, now) : null,
    mine: mine.map((r) => ({ id: r.id, amount: r.amount, fee: r.fee, counted: counted(r, st), receivedOn: r.receivedOn, method: r.method, named: r.named, period: periodLabel(periodKey(r.receivedOn, st.goal.period)) }))
  };
}
async function setDonationNamed(db, memberId, id, named) {
  const [row] = await db.select({ memberId: donation.memberId }).from(donation).where(eq(donation.id, id)).limit(1);
  if (!row || row.memberId !== memberId) throw new ServiceError("Diese Spende gibt es nicht.", 404);
  await db.update(donation).set({ named }).where(eq(donation.id, id));
  return { ok: true };
}
async function publicDonationGoal(db, now = /* @__PURE__ */ new Date()) {
  const st = await loadDonationSettings(db);
  if (!st.enabled || !st.places.landing || !st.publicSum) return null;
  const g = await goalStatus(db, st, now);
  if (!g.goal) return null;
  return { label: g.label, goal: g.goal, counted: g.counted, pct: g.pct, reached: g.reached };
}
async function donationsAdmin(db, q = {}, now = /* @__PURE__ */ new Date()) {
  const st = await loadDonationSettings(db);
  const [rows, members, totals] = await Promise.all([
    db.select({
      id: donation.id,
      memberId: donation.memberId,
      callsign: member.callsign,
      amount: donation.amount,
      fee: donation.fee,
      receivedOn: donation.receivedOn,
      method: donation.method,
      reference: donation.reference,
      named: donation.named,
      note: donation.note,
      createdAt: donation.createdAt
    }).from(donation).leftJoin(member, eq(member.id, donation.memberId)).where(q.period ? and(gte(donation.receivedOn, periodRange(q.period).from), lte(donation.receivedOn, periodRange(q.period).to)) : void 0).orderBy(desc(donation.receivedOn), desc(donation.id)).limit(500),
    db.select({ id: member.id, callsign: member.callsign }).from(member).where(eq(member.kind, "person")).orderBy(asc(member.callsign)),
    totalsByPeriod(db, st)
  ]);
  const periods = [...totals].sort((a, b) => b[0].localeCompare(a[0])).map(([k, sum]) => goalProgress(st, k, sum));
  return {
    settings: st,
    goal: await goalStatus(db, st, now),
    periods,
    members,
    donations: rows.map((r) => {
      var _a;
      return { ...r, counted: counted(r, st), callsign: r.memberId ? (_a = r.callsign) != null ? _a : "gel\xF6scht" : null, createdAt: r.createdAt.toISOString() };
    }),
    suggestFee: { pct: st.fee.pct, fixed: st.fee.fixed, example: suggestedFee(1e3, st.fee) }
  };
}
async function saveDonation(db, actor, id, input, now = /* @__PURE__ */ new Date()) {
  const err = donationInputError(input, donationDay(now));
  if (err) throw new ServiceError(err, 400);
  if (input.memberId != null) {
    const [m] = await db.select({ kind: member.kind }).from(member).where(eq(member.id, input.memberId)).limit(1);
    if (!m || m.kind !== "person") throw new ServiceError("Dieses Mitglied gibt es nicht.", 400);
  }
  const reference = input.reference.trim() || null;
  if (reference) {
    const [dup] = await db.select({ id: donation.id }).from(donation).where(and(eq(donation.reference, reference), isNotNull(donation.reference))).limit(1);
    if (dup && dup.id !== id) throw new ServiceError("Eine Spende mit dieser Referenz ist schon eingetragen.", 409);
  }
  const values = {
    memberId: input.memberId,
    amount: input.amount,
    fee: input.fee,
    receivedOn: input.receivedOn,
    method: input.method,
    reference,
    named: input.named,
    note: input.note.trim()
  };
  let did = id;
  if (id) {
    const [row] = await db.select({ id: donation.id }).from(donation).where(eq(donation.id, id)).limit(1);
    if (!row) throw new ServiceError("Diese Spende gibt es nicht mehr.", 404);
    await db.update(donation).set(values).where(eq(donation.id, id));
  } else {
    const [res] = await db.insert(donation).values({ ...values, createdById: actor.id });
    did = res.insertId;
  }
  await db.insert(auditLog).values({ actorId: actor.id, action: id ? "donation.update" : "donation.create", entity: "donation", entityId: String(did), data: { amount: input.amount, fee: input.fee, receivedOn: input.receivedOn, memberId: input.memberId } });
  const bonus = await syncDonationBonus(db, actor, now);
  return { id: did, bonus };
}
async function deleteDonation(db, actor, id, now = /* @__PURE__ */ new Date()) {
  const [row] = await db.select().from(donation).where(eq(donation.id, id)).limit(1);
  if (!row) throw new ServiceError("Diese Spende gibt es nicht mehr.", 404);
  await db.delete(donation).where(eq(donation.id, id));
  await db.insert(auditLog).values({ actorId: actor.id, action: "donation.delete", entity: "donation", entityId: String(id), data: { amount: row.amount, receivedOn: row.receivedOn, memberId: row.memberId } });
  await syncDonationBonus(db, actor, now);
  return { ok: true };
}

export { donationsAdmin as a, saveDonationSettings as b, setDonationNamed as c, deleteDonation as d, donationsView as e, publicDonationGoal as p, saveDonation as s };
//# sourceMappingURL=donations.mjs.map
