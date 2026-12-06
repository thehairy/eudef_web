import { S as ServiceError } from './member-admin.mjs';
import { Z as sanctionSettings, _ as loadMatrix, $ as PENALTY_EFFECTS, a0 as saveSetting, a1 as absenceAlertOf, a2 as SETTING_ALERT, a3 as matrixConfigOf, a4 as SETTING_MATRIX, a5 as sanctionRulesOf, a6 as SETTING_RULES } from './aar.mjs';
import { i as SANCTION_LEVELS } from './auth.mjs';
import { U as offenseRecord, g as auditLog, W as penalty, a1 as offenseStagePenalty, a0 as offenseStage, $ as offense, _ as sanctionLevel } from './db.mjs';
import { count, eq, and, max, asc } from 'drizzle-orm';

async function sanctionAdminData(db) {
  const [settings, matrix, used] = await Promise.all([
    sanctionSettings(db),
    loadMatrix(db),
    db.select({ offenseId: offenseRecord.offenseId, n: count() }).from(offenseRecord).groupBy(offenseRecord.offenseId)
  ]);
  return {
    ...settings,
    levels: matrix.levels.map((l) => {
      var _a, _b;
      return { ...l, permission: (_b = (_a = SANCTION_LEVELS.find((x) => x.key === l.key)) == null ? void 0 : _a.permission) != null ? _b : "" };
    }),
    penalties: matrix.penalties.map((p) => {
      var _a, _b;
      return { ...p, effectText: (_b = (_a = PENALTY_EFFECTS.find((e) => e.key === p.effect)) == null ? void 0 : _a.text) != null ? _b : "" };
    }),
    offenses: matrix.offenses.map((o) => {
      var _a, _b;
      return { ...o, records: (_b = (_a = used.find((u) => u.offenseId === o.id)) == null ? void 0 : _a.n) != null ? _b : 0 };
    })
  };
}
async function applySanctionAction(db, actor, a) {
  const res = await db.transaction((tx) => runSanction(tx, actor, a));
  await db.insert(auditLog).values({ actorId: actor.id, action: `sanctions.${a.type}`, entity: "sanction", entityId: "id" in a ? String(a.id) : "offenseId" in a ? String(a.offenseId) : res.id ? String(res.id) : null, data: a });
  return res;
}
const keyOf = (name) => name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 24) || "vergehen";
async function runSanction(db, actor, a) {
  var _a, _b;
  switch (a.type) {
    case "rules.save": {
      const r = sanctionRulesOf(a.rules);
      if (new Set(r.stages.map((x) => x.n)).size !== r.stages.length) throw new ServiceError("Jede Fehlen-Nummer darf nur einmal vorkommen.");
      if (new Set(r.roleStages.map((x) => x.n)).size !== r.roleStages.length) throw new ServiceError("Jede Fehlen-Nummer im Slot darf nur einmal vorkommen.");
      await saveSetting(db, actor.id, SETTING_RULES, r);
      return {};
    }
    case "matrix.save":
      await saveSetting(db, actor.id, SETTING_MATRIX, matrixConfigOf(a.matrix));
      return {};
    case "alert.save": {
      const cur = (await sanctionSettings(db)).alert;
      await saveSetting(db, actor.id, SETTING_ALERT, absenceAlertOf({ ...cur, ...a.alert }));
      return {};
    }
    case "offense.create": {
      const name = a.name.trim();
      if (!name) throw new ServiceError("Bitte einen Namen eingeben.");
      let key = keyOf(name);
      const taken = new Set((await db.select({ key: offense.key }).from(offense)).map((x) => x.key));
      for (let i = 2; taken.has(key); i++) key = `${keyOf(name).slice(0, 20)}-${i}`;
      const [last] = await db.select({ m: max(offense.sort) }).from(offense);
      const [res] = await db.insert(offense).values({ key, name, sort: ((_a = last == null ? void 0 : last.m) != null ? _a : -1) + 1 });
      const lowest = (await db.select().from(sanctionLevel).orderBy(asc(sanctionLevel.level)).limit(1))[0];
      if (lowest) await db.insert(offenseStage).values({ offenseId: res.insertId, stage: 1, levelId: lowest.id });
      return { id: res.insertId };
    }
    case "offense.update": {
      const name = a.name.trim();
      if (!name) throw new ServiceError("Der Name darf nicht leer sein.");
      if (a.autoSource) {
        const [other] = await db.select({ id: offense.id }).from(offense).where(eq(offense.autoSource, a.autoSource));
        if (other && other.id !== a.id) await db.update(offense).set({ autoSource: null }).where(eq(offense.id, other.id));
      }
      await db.update(offense).set({ name, autoSource: a.autoSource }).where(eq(offense.id, a.id));
      return {};
    }
    case "offense.delete": {
      const [u] = await db.select({ n: count() }).from(offenseRecord).where(eq(offenseRecord.offenseId, a.id));
      if (((_b = u == null ? void 0 : u.n) != null ? _b : 0) > 0) throw new ServiceError(`Dieses Vergehen wurde schon ${u.n}\xD7 verh\xE4ngt und kann nicht gel\xF6scht werden.`);
      await db.delete(offense).where(eq(offense.id, a.id));
      return {};
    }
    case "stage.save": {
      if (a.stage < 1 || a.stage > 3) throw new ServiceError("Stufe 1 bis 3.");
      const pens = await db.select().from(penalty);
      const idOf = (code) => {
        var _a2;
        return (_a2 = pens.find((p) => p.code === code)) == null ? void 0 : _a2.id;
      };
      await db.delete(offenseStagePenalty).where(and(eq(offenseStagePenalty.offenseId, a.offenseId), eq(offenseStagePenalty.stage, a.stage)));
      if (!a.exists) {
        if (a.stage === 1) throw new ServiceError("Stufe 1 muss es geben.");
        await db.delete(offenseStage).where(and(eq(offenseStage.offenseId, a.offenseId), eq(offenseStage.stage, a.stage)));
        return {};
      }
      const v = { levelId: a.levelId, minText: a.minText.trim().slice(0, 255), maxText: a.maxText.trim().slice(0, 255), midText: a.midText.trim().slice(0, 255) };
      await db.insert(offenseStage).values({ offenseId: a.offenseId, stage: a.stage, ...v }).onDuplicateKeyUpdate({ set: v });
      const codes = [.../* @__PURE__ */ new Set([...a.allowed, ...a.auto.map((x) => x.code)])];
      const rows = codes.map((code) => {
        const penaltyId = idOf(code);
        if (!penaltyId) throw new ServiceError(`Unbekannte Strafe ${code}.`);
        const au = a.auto.find((x) => x.code === code);
        const params = au ? Object.fromEntries(Object.entries({ frac: au.frac, weeks: au.weeks, days: au.days }).filter(([, x]) => x != null)) : null;
        return { offenseId: a.offenseId, stage: a.stage, penaltyId, automatic: !!au, params };
      });
      if (rows.length) await db.insert(offenseStagePenalty).values(rows);
      return {};
    }
    case "penalty.update": {
      const name = a.name.trim();
      if (!name) throw new ServiceError("Die Bezeichnung darf nicht leer sein.");
      await db.update(penalty).set({ name }).where(eq(penalty.id, a.id));
      return {};
    }
  }
}

export { applySanctionAction as a, sanctionAdminData as s };
//# sourceMappingURL=sanction-admin.mjs.map
