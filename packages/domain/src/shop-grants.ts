import { CLASS_NAME_RE, PRODUCT_LIMITS, WEAPON_POOLS, type WeaponScope } from './shop.ts'

/*
 * WUN-65: Items vergeben (Belohnungen, Gewinne) ohne Credits. Entweder ein Produkt aus dem Katalog (Dauerhaft, Abo,
 * Saisonal; beim Abo mit wählbarer Laufzeit) oder ein individuelles Item mit eigenem Namen, Klassennamen, Waffenklassen
 * und optionaler Laufzeit. Reine Prüfung ohne Datenbank; vergeben wird in apps/web/server/lib/shop-grants.ts.
 */

export const GRANT_LIMITS = { members: 50, reason: 512, reasonMin: 3 } as const

export type GrantItem
  = | { kind: 'product', productId: number, periodDays?: number | null }
    | { kind: 'custom', name: string, classNames: string[], scope: WeaponScope, scopeClasses: string[], alwaysAllowed: boolean, days: number | null }

export interface GrantInput {
  memberIds: number[]
  reason: string
  item: GrantItem
}

/** Prüfung vor dem Vergeben; null = in Ordnung. `pools`: erlaubte Waffenklassen für die Limitierung */
export function grantError(input: GrantInput, pools: readonly string[] = WEAPON_POOLS): string | null {
  if (!input.memberIds.length) return 'Bitte mindestens eine Person wählen.'
  if (new Set(input.memberIds).size > GRANT_LIMITS.members) return `Höchstens ${GRANT_LIMITS.members} Personen auf einmal.`
  const reason = input.reason.trim()
  if (reason.length < GRANT_LIMITS.reasonMin) return 'Bitte einen Grund angeben (z. B. „Gewinn Missions-Bingo“).'
  if (reason.length > GRANT_LIMITS.reason) return `Der Grund ist zu lang (höchstens ${GRANT_LIMITS.reason} Zeichen).`
  const it = input.item
  if (it.kind === 'product') return null
  if (!it.name.trim()) return 'Bitte einen Namen für das Item angeben.'
  if (it.name.trim().length > PRODUCT_LIMITS.name) return `Der Name ist zu lang (höchstens ${PRODUCT_LIMITS.name} Zeichen).`
  const classes = it.classNames.map(c => c.trim()).filter(Boolean)
  if (!classes.length) return 'Mindestens einen Klassennamen angeben.'
  if (classes.length > PRODUCT_LIMITS.classes) return `Höchstens ${PRODUCT_LIMITS.classes} Klassennamen.`
  const bad = classes.find(c => !CLASS_NAME_RE.test(c))
  if (bad) return `„${bad}“ ist kein gültiger Klassenname (Buchstaben, Ziffern, _ . -).`
  const lower = classes.map(c => c.toLowerCase())
  if (new Set(lower).size !== lower.length) return 'Ein Klassenname steht doppelt.'
  if (it.scope !== 'alle') {
    if (!it.scopeClasses.length) return 'Bitte mindestens eine Waffenklasse wählen.'
    const unknown = it.scopeClasses.find(c => !pools.includes(c))
    if (unknown) return `Unbekannte Waffenklasse „${unknown}“.`
  }
  if (it.days != null && (!Number.isInteger(it.days) || it.days < 1 || it.days > PRODUCT_LIMITS.days)) return 'Die Laufzeit muss zwischen 1 und 3650 Tagen liegen (leer = dauerhaft).'
  return null
}
