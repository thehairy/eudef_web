/**
 * 06.5 Sanktionen (Recht „Sanktionsstaffel bearbeiten“, AD-16): Wartezeit-Staffel, Rollenregel, Sanktionsmatrix
 * (Vergehen, Stufen, erlaubte und automatische Strafen), Punkte & Abbau, Hinweis-Schwellen, Strafenkatalog, Ebenen.
 * Alle Änderungen stehen im audit_log (`sanctions.*`).
 */
import { and, asc, count, eq, max, schema as s } from '@eudef/db'
import {
  type AbsenceAlertConfig, absenceAlertOf, type MatrixConfig, matrixConfigOf, PENALTY_EFFECTS, SANCTION_LEVELS, type SanctionRules, sanctionRulesOf,
} from '@eudef/domain'
import { type Actor, ServiceError } from './member-admin.ts'
import type { Db } from './people.ts'
import { loadMatrix, saveSetting, SETTING_ALERT, SETTING_MATRIX, SETTING_RULES, sanctionSettings } from './sanctions.ts'

export async function sanctionAdminData(db: Db) {
  const [settings, matrix, used] = await Promise.all([
    sanctionSettings(db),
    loadMatrix(db),
    db.select({ offenseId: s.offenseRecord.offenseId, n: count() }).from(s.offenseRecord).groupBy(s.offenseRecord.offenseId),
  ])
  return {
    ...settings,
    levels: matrix.levels.map(l => ({ ...l, permission: SANCTION_LEVELS.find(x => x.key === l.key)?.permission ?? '' })),
    penalties: matrix.penalties.map(p => ({ ...p, effectText: PENALTY_EFFECTS.find(e => e.key === p.effect)?.text ?? '' })),
    offenses: matrix.offenses.map(o => ({ ...o, records: used.find(u => u.offenseId === o.id)?.n ?? 0 })),
  }
}

export interface StageInput {
  offenseId: number
  stage: number
  exists: boolean
  levelId: number
  minText: string
  maxText: string
  midText: string
  allowed: string[]
  auto: { code: string, frac?: number, weeks?: number, days?: number, credits?: number }[]
}

export type SanctionAction
  = | { type: 'rules.save', rules: SanctionRules }
    | { type: 'matrix.save', matrix: MatrixConfig }
    | { type: 'alert.save', alert: Pick<AbsenceAlertConfig, 'streak' | 'count' | 'months'> }
    | { type: 'offense.create', name: string }
    | { type: 'offense.update', id: number, name: string, autoSource: 'training_absence' | 'drill_absence' | null }
    | { type: 'offense.delete', id: number }
    | ({ type: 'stage.save' } & StageInput)
    | { type: 'penalty.update', id: number, name: string }

export async function applySanctionAction(db: Db, actor: Actor, a: SanctionAction): Promise<{ id?: number }> {
  const res = await db.transaction(tx => runSanction(tx, actor, a))
  await db.insert(s.auditLog).values({ actorId: actor.id, action: `sanctions.${a.type}`, entity: 'sanction', entityId: 'id' in a ? String(a.id) : 'offenseId' in a ? String(a.offenseId) : res.id ? String(res.id) : null, data: a as unknown as Record<string, unknown> })
  return res
}

const keyOf = (name: string) => name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24) || 'vergehen'

async function runSanction(db: Db, actor: Actor, a: SanctionAction): Promise<{ id?: number }> {
  switch (a.type) {
    case 'rules.save': {
      const r = sanctionRulesOf(a.rules)
      if (new Set(r.stages.map(x => x.n)).size !== r.stages.length) throw new ServiceError('Jede Fehlen-Nummer darf nur einmal vorkommen.')
      if (new Set(r.roleStages.map(x => x.n)).size !== r.roleStages.length) throw new ServiceError('Jede Fehlen-Nummer im Slot darf nur einmal vorkommen.')
      await saveSetting(db, actor.id, SETTING_RULES, r)
      return {}
    }
    case 'matrix.save':
      await saveSetting(db, actor.id, SETTING_MATRIX, matrixConfigOf(a.matrix))
      return {}
    case 'alert.save': {
      const cur = (await sanctionSettings(db)).alert
      await saveSetting(db, actor.id, SETTING_ALERT, absenceAlertOf({ ...cur, ...a.alert }))
      return {}
    }
    case 'offense.create': {
      const name = a.name.trim()
      if (!name) throw new ServiceError('Bitte einen Namen eingeben.')
      let key = keyOf(name)
      const taken = new Set((await db.select({ key: s.offense.key }).from(s.offense)).map(x => x.key))
      for (let i = 2; taken.has(key); i++) key = `${keyOf(name).slice(0, 20)}-${i}`
      const [last] = await db.select({ m: max(s.offense.sort) }).from(s.offense)
      const [res] = await db.insert(s.offense).values({ key, name, sort: (last?.m ?? -1) + 1 })
      const lowest = (await db.select().from(s.sanctionLevel).orderBy(asc(s.sanctionLevel.level)).limit(1))[0]
      if (lowest) await db.insert(s.offenseStage).values({ offenseId: res.insertId, stage: 1, levelId: lowest.id })
      return { id: res.insertId }
    }
    case 'offense.update': {
      const name = a.name.trim()
      if (!name) throw new ServiceError('Der Name darf nicht leer sein.')
      if (a.autoSource) {
        const [other] = await db.select({ id: s.offense.id }).from(s.offense).where(eq(s.offense.autoSource, a.autoSource))
        if (other && other.id !== a.id) await db.update(s.offense).set({ autoSource: null }).where(eq(s.offense.id, other.id))
      }
      await db.update(s.offense).set({ name, autoSource: a.autoSource }).where(eq(s.offense.id, a.id))
      return {}
    }
    case 'offense.delete': {
      const [u] = await db.select({ n: count() }).from(s.offenseRecord).where(eq(s.offenseRecord.offenseId, a.id))
      if ((u?.n ?? 0) > 0) throw new ServiceError(`Dieses Vergehen wurde schon ${u!.n}× verhängt und kann nicht gelöscht werden.`)
      await db.delete(s.offense).where(eq(s.offense.id, a.id))
      return {}
    }
    case 'stage.save': {
      if (a.stage < 1 || a.stage > 3) throw new ServiceError('Stufe 1 bis 3.')
      const pens = await db.select().from(s.penalty)
      const idOf = (code: string) => pens.find(p => p.code === code)?.id
      await db.delete(s.offenseStagePenalty).where(and(eq(s.offenseStagePenalty.offenseId, a.offenseId), eq(s.offenseStagePenalty.stage, a.stage)))
      if (!a.exists) {
        if (a.stage === 1) throw new ServiceError('Stufe 1 muss es geben.')
        await db.delete(s.offenseStage).where(and(eq(s.offenseStage.offenseId, a.offenseId), eq(s.offenseStage.stage, a.stage)))
        return {}
      }
      const v = { levelId: a.levelId, minText: a.minText.trim().slice(0, 255), maxText: a.maxText.trim().slice(0, 255), midText: a.midText.trim().slice(0, 255) }
      await db.insert(s.offenseStage).values({ offenseId: a.offenseId, stage: a.stage, ...v }).onDuplicateKeyUpdate({ set: v })
      const codes = [...new Set([...a.allowed, ...a.auto.map(x => x.code)])]
      const rows = codes.map((code) => {
        const penaltyId = idOf(code)
        if (!penaltyId) throw new ServiceError(`Unbekannte Strafe ${code}.`)
        const au = a.auto.find(x => x.code === code)
        const params = au ? Object.fromEntries(Object.entries({ frac: au.frac, weeks: au.weeks, days: au.days, credits: au.credits }).filter(([, x]) => x != null)) : null
        return { offenseId: a.offenseId, stage: a.stage, penaltyId, automatic: !!au, params }
      })
      if (rows.length) await db.insert(s.offenseStagePenalty).values(rows)
      return {}
    }
    case 'penalty.update': {
      const name = a.name.trim()
      if (!name) throw new ServiceError('Die Bezeichnung darf nicht leer sein.')
      await db.update(s.penalty).set({ name }).where(eq(s.penalty.id, a.id))
      return {}
    }
  }
}
