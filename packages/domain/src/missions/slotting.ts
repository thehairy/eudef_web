import { evaluateMission, type MissionEval } from './conditions.ts'
import type { RotationHit } from './rotation.ts'
import { type Assignment, type GroupDef, slotKey, type SlotDef, type UnlockCode } from './types.ts'

/*
 * Slotregeln (SR-01 bis SR-09, MI-14 bis MI-16): Wer darf welchen Slot nehmen, wann ist ein Slot fest,
 * wer darf übernehmen. Wird im Browser (Anzeige) und auf dem Server (Prüfung) gleich gerechnet.
 */

export type SignupStatus = 'yes' | 'later' | 'no' | 'reserve' | 'leave'

export interface Firmness {
  fest: boolean
  /** 3 fester Inhaber/Zeus · 2 fest · 1 vorläufig (fest ab UP) · 0 ohne Freigabe */
  prio: 0 | 1 | 2 | 3
  kind: 'fixed' | 'zeus' | 'free' | 'up' | 'none' | 'rotation'
  /** Stufe, ab der ein vorläufiger Slot fest wird */
  upStage?: 1 | 2
}

/** Feste Slotfreigabe: X sofort, 1/2 ab dem jeweiligen UP; sonst nur durch den Zeus (SR-02 bis SR-05) */
export function firmness(code: UnlockCode, upsPassed: number): Firmness {
  if (code === 'X') return { fest: true, prio: 2, kind: 'free' }
  if (code === '1' || code === '2') {
    const n = Number(code) as 1 | 2
    return upsPassed >= n ? { fest: true, prio: 2, kind: 'free', upStage: n } : { fest: false, prio: 1, kind: 'up', upStage: n }
  }
  return { fest: false, prio: 0, kind: 'none' }
}

export function hasUnlock(code: UnlockCode): boolean {
  return code === 'X' || code === '1' || code === '2'
}

export interface SlottingInput {
  groups: readonly GroupDef[]
  assignment: Assignment
  /** Slot-Schlüssel, deren Belegung der Zeus eingeteilt oder bestätigt hat */
  zeusConfirmed: ReadonlySet<string>
  /** Anzahl erreichter UPs (0, 1, 2) */
  upsPassed: number
  /** Wirksame Freigabe eines Mitglieds für eine Rolle */
  codeOf: (memberId: number, roleId: number) => UnlockCode
  signupOf: (memberId: number) => SignupStatus | null
  isBaseRole: (roleId: number) => boolean
  /** Gäste (Nicht-Mitglieder, vom Zeus per Freitext eingetragen): Slot-Schlüssel → Name. Belegen den Slot. */
  guests?: Readonly<Record<string, string>>
  /** Folgen der Slot-Rotation für ein Mitglied auf einem Slot (mit fertigem Satz); fehlt = keine Rotation */
  rotation?: (memberId: number, key: string) => (RotationHit & { text: string }) | null
}

export interface SlotGate {
  ok: boolean
  why?: 'pending' | 'open' | 'left' | 'ban' | 'wait' | 'running'
  /** Ab wann slotten möglich ist */
  until?: Date
  /** Wartezeit in Stunden (why = wait) */
  hours?: number
  /** Herkunft der Sanktion */
  src?: string
}

/**
 * Darf das Mitglied gerade slotten? Erst ab „Anmeldung (Slots) öffnet“ (SR-20), nicht solange die Mission
 * auf Genehmigung wartet. Event-Sperre (SA-22) gilt zum Missionsbeginn, die Wartezeit aus Sanktionen (SR-21)
 * verschiebt den eigenen Slot-Beginn um n Stunden nach der Öffnung. Läuft die Mission, sind die Slots gesperrt.
 */
export function slotGate(input: {
  now: Date
  opensAt: Date | null
  pendingApproval: boolean
  discharged?: boolean
  /** Event-Sperre zum Missionsbeginn: bis wann */
  banUntil?: Date | null
  /** Wartezeit in Stunden zum Zeitpunkt der Öffnung */
  waitHours?: number
  /** Beginn der Anmeldung, wenn kein Öffnungszeitpunkt gesetzt ist (Veröffentlichung) */
  publishedAt?: Date | null
  waitSrc?: string
  /** Mission läuft, Slots sind gesperrt (Missions-Einstellungen, slotsLocked) */
  running?: boolean
}): SlotGate {
  if (input.discharged) return { ok: false, why: 'left' }
  if (input.banUntil) return { ok: false, why: 'ban', until: input.banUntil }
  if (input.running) return { ok: false, why: 'running' }
  if (input.pendingApproval) return { ok: false, why: 'pending' }
  if (input.opensAt && input.now < input.opensAt) return { ok: false, why: 'open', until: input.opensAt }
  if (input.waitHours && input.waitHours > 0) {
    const base = input.opensAt ?? input.publishedAt
    const until = base ? new Date(base.getTime() + input.waitHours * 36e5) : null
    if (until && input.now < until) return { ok: false, why: 'wait', until, hours: input.waitHours, src: input.waitSrc }
  }
  return { ok: true }
}

export interface SlotState {
  key: string
  slot: SlotDef
  group: GroupDef
  occupant: number | null
  /** Gast (kein Mitglied) auf dem Slot */
  guest: string | null
  /** Bedingung erfüllt (oder besetzt) */
  open: boolean
  /** Fester Slot, für den Inhaber reserviert */
  reserved: boolean
  /** Firmness des Inhabers (null = frei) */
  holder: Firmness | null
  /** Besetzt, aber Bedingung nicht mehr erfüllt (SR-11) */
  conditionLost: boolean
}

export class Slotting {
  readonly input: SlottingInput
  readonly ev: MissionEval
  private readonly bySlot = new Map<string, { g: GroupDef, s: SlotDef }>()
  private readonly slotOfMember = new Map<number, string>()

  constructor(input: SlottingInput) {
    this.input = input
    // Gäste zählen für Bedingungen wie Belegte (Wert -1: kein Mitglied)
    const filled = input.guests && Object.keys(input.guests).length
      ? { ...Object.fromEntries(Object.keys(input.guests).map(k => [k, -1])), ...input.assignment }
      : input.assignment
    this.ev = evaluateMission(input.groups, filled, input.isBaseRole)
    for (const g of input.groups) g.slots.forEach((s, i) => this.bySlot.set(slotKey(g.key, i), { g, s }))
    for (const [k, m] of Object.entries(input.assignment)) this.slotOfMember.set(m, k)
  }

  slotOf(memberId: number): string | null {
    return this.slotOfMember.get(memberId) ?? null
  }

  find(key: string) {
    return this.bySlot.get(key) ?? null
  }

  guestOf(key: string): string | null {
    return this.input.guests?.[key] ?? null
  }

  /** Fester Inhaber ist abgemeldet (Nein, Reserve, Urlaub) oder sitzt schon woanders → Slot ist frei */
  fixedHolderAway(s: SlotDef, key: string): boolean {
    const fix = s.fixedMemberId
    if (!fix) return true
    const st = this.input.signupOf(fix)
    if (st === 'no' || st === 'reserve' || st === 'leave') return true
    const elsewhere = this.slotOfMember.get(fix)
    return !!elsewhere && elsewhere !== key
  }

  holderFirmness(key: string): Firmness | null {
    const occ = this.input.assignment[key]
    const ref = this.bySlot.get(key)
    if (occ === undefined || !ref) return null
    if (ref.s.fixedMemberId === occ) return { fest: true, prio: 3, kind: 'fixed' }
    if (this.input.zeusConfirmed.has(key)) return { fest: true, prio: 3, kind: 'zeus' }
    const f = firmness(this.input.codeOf(occ, ref.s.roleId), this.input.upsPassed)
    // Rotation „nur vorläufig“: wer sonst fest säße, kann von jedem mit fester Freigabe übernommen werden
    if (f.prio === 2 && this.input.rotation?.(occ, key)?.soft) return { fest: false, prio: 1, kind: 'rotation' }
    return f
  }

  /** Rotation verhindert Eintragen bzw. Übernehmen auf diesem Slot (Grund) */
  rotationBlock(memberId: number, key: string, takeOver = false): string | null {
    const hit = this.input.rotation?.(memberId, key)
    if (!hit) return null
    return hit.block || hit.waitUntil || (takeOver && hit.noTakeover) ? hit.text : null
  }

  state(key: string): SlotState | null {
    const ref = this.bySlot.get(key)
    if (!ref) return null
    const { g, s } = ref
    const occupant = this.input.assignment[key] ?? null
    const guest = occupant === null ? this.guestOf(key) : null
    const index = Number(key.slice(key.lastIndexOf(':') + 1))
    const condOk = this.ev.open(g.key, index)
    return {
      key,
      slot: s,
      group: g,
      occupant,
      guest,
      open: occupant !== null || guest !== null || condOk,
      reserved: !!s.fixedMemberId && occupant === null && guest === null && !this.fixedHolderAway(s, key),
      holder: this.holderFirmness(key),
      conditionLost: occupant !== null && !!s.condition && s.condition.k !== 'wb' && !condOk,
    }
  }

  /** Freien Slot nehmen (MI-14): offen oder für einen selbst reserviert; „verboten“ sperrt (SR-06) */
  canJoin(memberId: number, key: string): { ok: true, withoutUnlock: boolean } | { ok: false, reason: string } {
    const st = this.state(key)
    if (!st) return { ok: false, reason: 'Diesen Slot gibt es nicht mehr.' }
    if (st.occupant !== null || st.guest !== null) return { ok: false, reason: 'Der Slot ist schon besetzt.' }
    const code = this.input.codeOf(memberId, st.slot.roleId)
    if (code === 'N') return { ok: false, reason: 'Diese Rolle ist für dich gesperrt.' }
    const mine = st.slot.fixedMemberId === memberId
    if (st.reserved && !mine) return { ok: false, reason: 'Der Slot ist für den festen Inhaber reserviert.' }
    if (!st.open && !mine) return { ok: false, reason: 'Der Slot ist noch gesperrt.' }
    const rot = this.rotationBlock(memberId, key)
    if (rot) return { ok: false, reason: rot }
    return { ok: true, withoutUnlock: !hasUnlock(code) && !mine }
  }

  /**
   * Übernehmen (MI-15, SR-08): nur einen nicht festen Slot, nur mit eigener Freigabe und nur, wenn man
   * zu diesem Zeitpunkt fester säße als der Inhaber.
   */
  canTakeOver(memberId: number, key: string): { ok: true, displaced: number } | { ok: false, reason: string } {
    const st = this.state(key)
    if (st?.guest) return { ok: false, reason: 'Auf dem Slot sitzt ein Gast – nur der Zeus kann ihn umbesetzen.' }
    if (!st || st.occupant === null) return { ok: false, reason: 'Der Slot ist nicht besetzt.' }
    if (st.occupant === memberId) return { ok: false, reason: 'Das ist schon dein Slot.' }
    const h = st.holder!
    if (h.fest) return { ok: false, reason: 'Der Slot ist fest vergeben.' }
    const mine = firmness(this.input.codeOf(memberId, st.slot.roleId), this.input.upsPassed)
    if (!hasUnlock(this.input.codeOf(memberId, st.slot.roleId)) || mine.prio <= h.prio) return { ok: false, reason: 'Deine Freigabe reicht zum Übernehmen nicht.' }
    const rot = this.rotationBlock(memberId, key, true)
    if (rot) return { ok: false, reason: rot }
    return { ok: true, displaced: st.occupant }
  }
}
