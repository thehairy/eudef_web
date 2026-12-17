/**
 * Slotfreigaben aus Regeln auf Discord ankündigen (WUN-56): Bedingte Freigaben werden live berechnet und stehen nie als
 * eigene Freigabe in der Akte. Damit eine neu greifende Regel trotzdem angekündigt wird, vergleichen die Auslöser
 * (Regeln speichern, Rangänderung, Freigabe einer Bedingungsrolle, Ausbildungscenter) die wirksamen Stufen vorher und
 * nachher und melden nur Verbesserungen per Nachricht `personnel.unlockRule`.
 */
import { and, eq, inArray, isNull, schema as s } from '@eudef/db'
import { deriveUnlock, type RuleLabels, UNLOCK_LABELS, type UnlockCode, type UnlockContext, unlockConditionText, unlockRank, type UnlockRule } from '@eudef/domain'
import { loadMaster, type MissionMaster } from './mission-data.ts'
import type { Db } from './people.ts'
import { announcePersonnel } from './personnel-messages.ts'

/** Wirksame Stufe je Mitglied und Rolle mit der Regel, die sie angehoben hat */
export type UnlockSnapshot = Map<number, Map<number, { code: UnlockCode, rule: UnlockRule | null }>>

/** Wirksame Freigaben aktiver Personen (ohne `memberIds` alle), ohne Sanktionen und ohne deaktivierte Rollen */
export async function unlockSnapshot(db: Db, memberIds?: number[], master?: MissionMaster): Promise<UnlockSnapshot> {
  const out: UnlockSnapshot = new Map()
  if (memberIds && !memberIds.length) return out
  const m = master ?? await loadMaster(db)
  const members = await db.select({ id: s.member.id, rankId: s.member.rankId }).from(s.member)
    .where(and(eq(s.member.kind, 'person'), isNull(s.member.dischargedOn), memberIds ? inArray(s.member.id, memberIds) : undefined))
  if (!members.length) return out
  const rows = await db.select().from(s.unlock).where(inArray(s.unlock.memberId, members.map(x => x.id)))
  const progress = await (await import('./training.ts')).liveRuleProgress(db, m.rules, members.map(x => x.id))
  const roles = m.roleList.filter(r => !r.disabled)
  for (const p of members) {
    const ctx: UnlockContext = {
      own: new Map(rows.filter(u => u.memberId === p.id).map(u => [u.roleId, u.level as UnlockCode])),
      baseRoleIds: m.baseRoleIds,
      lockedRoleIds: m.lockedRoleIds,
      rules: m.rules,
      rankId: p.rankId,
      progress: progress?.get(p.id),
    }
    out.set(p.id, new Map(roles.map(r => [r.id, deriveUnlock(ctx, r.id)])))
  }
  return out
}

export interface RuleGain { roleId: number, code: UnlockCode, rule: UnlockRule }

/**
 * Durch eine Regel verbesserte Stufen je Mitglied: nachher besser als vorher und von einer Regel angehoben. `skip` =
 * Rollen, die gerade von Hand geändert wurden (die kündigt die normale Slotfreigabe-Nachricht an).
 */
export function ruleGains(before: UnlockSnapshot, after: UnlockSnapshot, skip?: (memberId: number, roleId: number) => boolean): Map<number, RuleGain[]> {
  const out = new Map<number, RuleGain[]>()
  for (const [memberId, roles] of after) {
    const prev = before.get(memberId)
    if (!prev) continue
    for (const [roleId, a] of roles) {
      if (!a.rule || skip?.(memberId, roleId)) continue
      if (unlockRank(a.code) <= unlockRank(prev.get(roleId)?.code ?? '-')) continue
      let list = out.get(memberId)
      if (!list) out.set(memberId, list = [])
      list.push({ roleId, code: a.code, rule: a.rule })
    }
  }
  return out
}

export interface RuleUnlockLine {
  role: string
  level: string
  /** Bedingung der Regel („Gruppenführer mindestens Freigeschaltet“, „Rang Feldwebel“, „mind. 20 h als …“) */
  why: string
}

/**
 * Namen für Regeltexte inkl. Bereichen und Meilensteinen (Ausbildungsregeln); ohne sie stünde in Texten „Unbekannter
 * Bereich“ (BUG-27)
 */
export async function ruleLabels(db: Db, m: MissionMaster): Promise<RuleLabels> {
  const milestones = await db.select({ id: s.milestone.id, name: s.milestone.name }).from(s.milestone)
  return {
    role: m.roleName,
    rank: m.rankName,
    area: id => m.areas.find(a => a.id === id)?.name ?? 'Unbekannter Bereich',
    milestone: id => milestones.find(x => x.id === id)?.name ?? 'Unbekannter Meilenstein',
  }
}

/** Je Mitglied eine Ankündigung `personnel.unlockRule`; nur bei eingeschaltetem Bot und eingeschalteter Nachricht */
export async function announceRuleLines(db: Db, lines: Map<number, RuleUnlockLine[]>, von: string, now = new Date()) {
  let n = 0
  for (const [memberId, list] of lines) {
    if (!list.length) continue
    const ok = await announcePersonnel(db, 'personnel.unlockRule', memberId, {
      freigaben: list.map(l => `• ${l.role}: ${l.level}`).join('\n'),
      freigaben_regel: list.map(l => `• ${l.role}: ${l.level} (${l.why})`).join('\n'),
      rollen: list.map(l => l.role).join(', '),
      regeln: [...new Set(list.map(l => l.why))].join('; '),
      von,
    }, now)
    if (ok) n++
  }
  return n
}

/** Verbesserungen aus `ruleGains` ankündigen */
export async function announceRuleGains(db: Db, gains: Map<number, RuleGain[]>, von: string, master?: MissionMaster, now = new Date()) {
  if (!gains.size) return 0
  const m = master ?? await loadMaster(db)
  const labels = await ruleLabels(db, m)
  const lines = new Map([...gains].map(([memberId, list]) => [memberId, list.map(g => ({
    role: m.roleName(g.roleId),
    level: UNLOCK_LABELS[g.code],
    why: unlockConditionText(g.rule, labels),
  }))]))
  return announceRuleLines(db, lines, von, now)
}

/**
 * Eine Änderung mit Vorher-Nachher-Vergleich ausführen und neu greifende Regeln ankündigen. Ein Fehler beim Ankündigen
 * lässt die Änderung nie scheitern (die Nachricht geht ohnehin über die Outbox).
 */
export async function withRuleAnnouncements<T>(db: Db, memberIds: number[] | undefined, von: string, run: () => Promise<T>, skip?: (memberId: number, roleId: number) => boolean): Promise<T> {
  let before: UnlockSnapshot | null = null
  try {
    before = await unlockSnapshot(db, memberIds)
  }
  catch (e) {
    console.error('[rule-unlocks] Vorher-Stand', e)
  }
  const result = await run()
  if (before?.size) {
    try {
      const master = await loadMaster(db)
      await announceRuleGains(db, ruleGains(before, await unlockSnapshot(db, memberIds, master), skip), von, master)
    }
    catch (e) {
      console.error('[rule-unlocks] Ankündigung', e)
    }
  }
  return result
}
