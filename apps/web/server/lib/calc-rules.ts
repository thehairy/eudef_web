/**
 * Rechenregeln in Versionen (Stunden, Beförderung): welche Version gerade zählt. Die Versionen legt der Code fest
 * (@eudef/domain CALC_RULES), den Stand je Regel hält das setting `calcRules`. Umschalten wirkt sofort: Der Prozess hält
 * den Stand höchstens CALC_RULES_CACHE_MS im Speicher und verwirft ihn bei jeder Änderung.
 *
 * Alle Stellen, die Stunden oder den Beförderungsstand rechnen, holen sich die Funktionen über `activeCalcRules` und
 * nehmen sonst nichts direkt aus der Domain; die Vergleichsseite übergibt stattdessen eine andere Version.
 */
import { eq, schema as s } from '@eudef/db'
import {
  activeVersions, CALC_RULES_SETTING, type CalcRuleKey, type CalcRules, type CalcRuleState, calcRuleStates, calcRulesFor, type CalcRuleStored,
  normalizeCalcRulesStored,
} from '@eudef/domain'
import type { Db } from './people.ts'

/** So lange gilt der Stand im Speicher (andere Prozesse sehen eine Änderung spätestens danach) */
export const CALC_RULES_CACHE_MS = 5_000

let cache: { at: number, stored: Promise<Partial<Record<CalcRuleKey, CalcRuleStored>>> } | null = null

/** Nach jeder Änderung: der nächste Aufruf liest neu */
export function dropCalcRulesCache() {
  cache = null
}

async function readStored(db: Db) {
  const [row] = await db.select({ value: s.setting.value }).from(s.setting).where(eq(s.setting.key, CALC_RULES_SETTING)).limit(1)
  return normalizeCalcRulesStored(row?.value)
}

/** Gespeicherter Stand je Regel (aus dem Zwischenspeicher, höchstens CALC_RULES_CACHE_MS alt) */
export function loadCalcRulesStored(db: Db, now = Date.now()) {
  if (cache && now - cache.at < CALC_RULES_CACHE_MS) return cache.stored
  const stored = readStored(db)
  cache = { at: now, stored }
  // Fehler nicht zwischenspeichern
  stored.catch(() => {
    if (cache?.stored === stored) cache = null
  })
  return stored
}

/** Zustand aller Regeln: zählende Version, Vergleichsversion, Modus, Hinweis zum Ausbauen */
export async function loadCalcRuleStates(db: Db, now = new Date()): Promise<Record<CalcRuleKey, CalcRuleState>> {
  return calcRuleStates(await loadCalcRulesStored(db, now.getTime()), now)
}

/** Die Funktionen der Versionen, die gerade zählen */
export async function activeCalcRules(db: Db): Promise<CalcRules> {
  return calcRulesFor(activeVersions(await loadCalcRuleStates(db)))
}

/** `calc` wenn übergeben, sonst die zählenden Versionen */
export function calcOr(db: Db, calc?: CalcRules): Promise<CalcRules> | CalcRules {
  return calc ?? activeCalcRules(db)
}
