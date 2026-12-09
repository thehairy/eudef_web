/*
 * Funkplan auf dem Server: Gerätekatalog mit Bändern, Nutzung der Geräte, Funk einer Mission ändern
 * (Zeus alle Netze, Gruppenführer die Shortrange-Netze der eigenen Gruppe).
 */
import { asc, eq, loadSlotList, schema as s, type Database, type StoredGroup } from '@eudef/db'
import {
  type GroupRadio, isZeusGroup, type ListRadio, normalizeGroupRadio, normalizeListRadio, normalizeRadioSetting, type RadioDevice, type RadioSetting, slotRadioRole,
} from '@eudef/domain'
import { type Actor, ServiceError } from './member-admin.ts'
import type { Db } from './people.ts'

type Tx = Parameters<Parameters<Database['transaction']>[0]>[0]

async function audit(db: Db, actor: Actor, action: string, entity: string, entityId: number, data: Record<string, unknown>) {
  await db.insert(s.auditLog).values({ actorId: actor.id, action, entity, entityId: String(entityId), data })
}

export async function loadRadioDevices(db: Db): Promise<RadioDevice[]> {
  const rows = await db.select().from(s.catalogRadio).orderBy(asc(s.catalogRadio.sort), asc(s.catalogRadio.id))
  return rows.map(r => ({
    id: r.id,
    name: r.name,
    isDefault: r.isDefault,
    reach: r.reach,
    tuning: r.tuning,
    bandMin: r.bandMin,
    bandMax: r.bandMax,
    recMin: r.recMin,
    recMax: r.recMax,
    blocks: r.blocks,
    channels: r.channels,
    stepKhz: r.stepKhz,
    channelLabel: r.channelLabel,
    freeLabel: r.freeLabel,
  }))
}

/** Wie oft ein Gerät in Vorlagen, Presets und Missionen vorkommt (Teams, Trupps, Longrange-Netze) */
export async function radioUsage(db: Db): Promise<Map<number, number>> {
  const [groups, squads, sets, missions] = await Promise.all([
    db.select({ r: s.slotGroup.radio }).from(s.slotGroup),
    db.select({ r: s.slotSquad.radio }).from(s.slotSquad),
    db.select({ r: s.teamSet.radio }).from(s.teamSet),
    db.select({ r: s.mission.radio }).from(s.mission),
  ])
  const out = new Map<number, number>()
  const add = (id: number | null | undefined) => {
    if (id) out.set(id, (out.get(id) ?? 0) + 1)
  }
  for (const g of groups) add(g.r?.sr?.radioId)
  for (const q of squads) add(q.r?.radioId)
  for (const l of [...sets, ...missions]) for (const n of l.r?.nets ?? []) add(n.radioId)
  return out
}

export interface RadioDeviceInput {
  reach: 'kurz' | 'lang'
  tuning: 'mhz' | 'kanal' | 'preset'
  bandMin: number | null
  bandMax: number | null
  recMin: number | null
  recMax: number | null
  blocks: number | null
  channels: number | null
  /** undefined = gespeicherten Wert behalten */
  stepKhz?: number | null
  channelLabel?: string | null
  freeLabel?: string | null
}

/**
 * Reichweite, Einstellart und Bänder eines Geräts (Karten & Loadouts → Funkgeräte). Jedes Feld speichert einzeln,
 * darum darf ein Paar halb ausgefüllt sein (geprüft wird erst mit beiden Werten). Ein Wechsel der Einstellart
 * behält Band bzw. Blöcke/Kanäle der anderen Art: zurückschalten bringt sie wieder (thehairy 08.12.2026).
 */
export async function updateRadioDevice(db: Database, actor: Actor, id: number, input: RadioDeviceInput) {
  const pair = (a: number | null, b: number | null, what: string) => {
    if (a !== null && b !== null && a > b) throw new ServiceError(`${what}: der erste Wert muss kleiner sein.`, 400)
  }
  pair(input.bandMin, input.bandMax, 'Band')
  pair(input.recMin, input.recMax, 'Empfohlen')
  await db.transaction(async (tx: Tx) => {
    const [r] = await tx.select().from(s.catalogRadio).where(eq(s.catalogRadio.id, id))
    if (!r) throw new ServiceError('Funkgerät nicht gefunden.', 404)
    const values = {
      reach: input.reach,
      tuning: input.tuning,
      bandMin: input.bandMin,
      bandMax: input.bandMax,
      recMin: input.recMin,
      recMax: input.recMax,
      blocks: input.blocks,
      channels: input.channels,
      stepKhz: input.stepKhz === undefined ? r.stepKhz : input.stepKhz,
      channelLabel: input.channelLabel === undefined ? r.channelLabel : input.channelLabel?.trim().slice(0, 16) || null,
      freeLabel: input.freeLabel === undefined ? r.freeLabel : input.freeLabel?.trim().slice(0, 16) || null,
    }
    // Wechselt das Standardgerät die Reichweite, ist es dort nicht mehr automatisch Standard
    const isDefault = r.isDefault && r.reach === input.reach
    await tx.update(s.catalogRadio).set({ ...values, isDefault }).where(eq(s.catalogRadio.id, id))
    await audit(tx, actor, 'catalog.radio.update', 'catalog_radio', id, { name: r.name, ...values })
  })
}

/* ---------------------------------------------------------------- Mission */

export interface MissionRadioEdit {
  nets?: ListRadio['nets']
  teams?: Record<string, { sr?: RadioSetting | null, lr?: string | null, reportsTo?: string, squads?: Record<string, RadioSetting | null> }>
}

/** Gruppen, deren Shortrange-Netze ein Mitglied als Teamführer ändern darf (belegter Führungsslot) */
export function leadGroupsOf(groups: readonly StoredGroup[], assignment: Record<string, number>, memberId: number): string[] {
  const out: string[] = []
  for (const g of groups) {
    if (isZeusGroup(g)) continue
    if (g.slots.some((_, i) => assignment[`${g.key}:${i}`] === memberId && slotRadioRole(g, i) === 'lead')) out.push(g.key)
  }
  return out
}

/**
 * Funk einer Mission ändern. `scope` = 'all' (Zeus, Missionsbauer) oder die Gruppen, die jemand führt:
 * dann nur Shortrange-Netze (Team und Trupps) dieser Gruppen, keine Longrange-Netze, kein „Meldet an“.
 */
export async function saveMissionRadio(db: Database, actor: Actor, missionId: number, edit: MissionRadioEdit, scope: 'all' | string[]) {
  const all = scope === 'all'
  if (!all && edit.nets) throw new ServiceError('Longrange-Netze ändert der Zeus.', 403)
  await db.transaction(async (tx: Tx) => {
    const groups = await loadSlotList(tx, { missionId })
    const changed: string[] = []
    for (const [key, t] of Object.entries(edit.teams ?? {})) {
      const g = groups.find(x => x.key === key)
      if (!g?.id) throw new ServiceError(`Team „${key}“ gibt es in dieser Mission nicht.`, 400)
      if (!all && !scope.includes(key)) throw new ServiceError(`Das Team ${g.name} darfst du nicht ändern.`, 403)
      if (!all && (t.lr !== undefined || t.reportsTo !== undefined)) throw new ServiceError('Longrange und „Meldet an“ ändert der Zeus.', 403)
      const cur: GroupRadio = g.radio ?? { sr: null, lr: null, reportsTo: '' }
      const next = normalizeGroupRadio({
        sr: t.sr === undefined ? cur.sr : t.sr,
        lr: t.lr === undefined ? cur.lr : t.lr,
        reportsTo: t.reportsTo === undefined ? cur.reportsTo : t.reportsTo,
      })
      await tx.update(s.slotGroup).set({ radio: next }).where(eq(s.slotGroup.id, g.id))
      for (const [qk, r] of Object.entries(t.squads ?? {})) {
        if (!g.squads.some(q => q.key === qk)) throw new ServiceError(`Trupp „${qk}“ gibt es in ${g.name} nicht.`, 400)
        const rows = await tx.select({ id: s.slotSquad.id, key: s.slotSquad.key }).from(s.slotSquad).where(eq(s.slotSquad.groupId, g.id))
        const row = rows.find(x => x.key === qk)
        if (row) await tx.update(s.slotSquad).set({ radio: normalizeRadioSetting(r) }).where(eq(s.slotSquad.id, row.id))
      }
      changed.push(g.name)
    }
    if (edit.nets) {
      const list = normalizeListRadio({ nets: edit.nets })
      await tx.update(s.mission).set({ radio: list }).where(eq(s.mission.id, missionId))
      changed.push('Longrange')
    }
    await audit(tx, actor, 'mission.radio', 'mission', missionId, { changed })
  })
}
