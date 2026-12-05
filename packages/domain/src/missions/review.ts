import { type Assignment, type GroupDef, groupShortName, slotKey } from './types.ts'

/*
 * „Prüfen & speichern“ im Zeus-Modus (ME-20, ME-21): Änderungen an der Slotliste gesammelt vergleichen und
 * warnen, wenn eingetragene Spieler betroffen sind. Slots werden über ihre Datenbank-ID wiedererkannt.
 */

export interface ReviewItem {
  text: string
  label: string
  occupant: number | null
  change?: string
}

export interface EditReview {
  deleted: ReviewItem[]
  /** Besetzte Slots in Gruppen, die auf „Aus“ gestellt werden: die Spieler werden ausgetragen */
  switchedOff: ReviewItem[]
  changed: ReviewItem[]
  added: ReviewItem[]
  /** Weitere Änderungen (Freigabe, Trupp, Reihenfolge, Bedingung) */
  other: number
  /** Betroffene Spieler (Mitglieds-IDs) */
  affected: number[]
  /** Text für die Discord-Ankündigung, leer ohne Betroffene */
  announcement: string
}

interface Ctx {
  roleName: (id: number) => string
  areaName: (id: number) => string
  memberName: (id: number) => string
  /** Kopfzeile der Ankündigung (Titel, Termin) */
  heading: string
}

export function editReview(base: readonly GroupDef[], baseAssignment: Assignment, next: readonly GroupDef[], ctx: Ctx): EditReview {
  type Pos = { g: GroupDef, i: number, occ: number | null }
  const idx = (groups: readonly GroupDef[], asg?: Assignment) => {
    const m = new Map<number, Pos>()
    for (const g of groups) {
      g.slots.forEach((s, i) => {
        if (s.id) m.set(s.id, { g, i, occ: asg ? asg[slotKey(g.key, i)] ?? null : null })
      })
    }
    return m
  }
  const B = idx(base, baseAssignment)
  const N = idx(next)
  const lbl = (g: GroupDef, roleId: number) => `${groupShortName(g.name)} · ${ctx.roleName(roleId)}`
  const deleted: ReviewItem[] = []
  const switchedOff: ReviewItem[] = []
  const changed: ReviewItem[] = []
  const added: ReviewItem[] = []
  let other = 0

  for (const [id, o] of B) {
    const os = o.g.slots[o.i]!
    const n = N.get(id)
    const label = lbl(o.g, os.roleId)
    const who = o.occ !== null ? ctx.memberName(o.occ) : ''
    if (!n) {
      deleted.push({ label, occupant: o.occ, text: label + (o.occ !== null ? ` – ${who} wird ausgetragen und muss sich neu slotten` : ' (frei)') })
      continue
    }
    const ns = n.g.slots[n.i]!
    if (o.occ !== null && n.g.mode === 'off') {
      switchedOff.push({ label, occupant: o.occ, text: `${label} – Gruppe ausgeschaltet, ${who} wird ausgetragen und muss sich neu slotten` })
      continue
    }
    const ch: string[] = []
    if (os.roleId !== ns.roleId) ch.push(`Rolle ${ctx.roleName(os.roleId)} → ${ctx.roleName(ns.roleId)}`)
    if (os.areaId !== ns.areaId) ch.push(`Bereich ${ctx.areaName(os.areaId)} → ${ctx.areaName(ns.areaId)}`)
    const moved = n.g.key !== o.g.key
    if (ch.length && o.occ !== null) changed.push({ label, occupant: o.occ, change: ch.join(', '), text: `${label}: ${ch.join(', ')} – ${who} bleibt eingetragen` })
    else if (ch.length || moved || JSON.stringify(os.condition) !== JSON.stringify(ns.condition) || os.squadKey !== ns.squadKey
      || os.fixedMemberId !== ns.fixedMemberId || os.note !== ns.note || os.buddyTeam !== ns.buddyTeam || os.dlcIds.join() !== ns.dlcIds.join()) other++
  }
  for (const g of next) {
    const bg = base.find(x => x.key === g.key)
    if (bg) {
      const cur = g.slots.map(s => s.id).filter(id => id && B.has(id))
      const old = bg.slots.map(s => s.id).filter(id => id && N.has(id))
      if (cur.join() !== old.join()) other++
      if (bg.name !== g.name || bg.note !== g.note || bg.side !== g.side || bg.mode !== g.mode || JSON.stringify(bg.squads) !== JSON.stringify(g.squads)) other++
    }
    else other++
    for (const s of g.slots) if (!s.id || !B.has(s.id)) added.push({ label: lbl(g, s.roleId), occupant: null, text: lbl(g, s.roleId) })
  }
  for (const g of base) if (!next.some(x => x.key === g.key) && !g.slots.length) other++

  const lines = [
    ...changed.map(c => `• ${c.label}: ${c.change} (betrifft @${ctx.memberName(c.occupant!)})`),
    ...deleted.filter(d => d.occupant !== null).map(d => `• ${d.label} entfällt – @${ctx.memberName(d.occupant!)} bitte neu slotten`),
    ...switchedOff.map(d => `• ${d.label}: Gruppe ausgeschaltet – @${ctx.memberName(d.occupant!)} bitte neu slotten`),
  ]
  const affected = [...changed, ...deleted, ...switchedOff].map(x => x.occupant).filter((x): x is number => x !== null)
  return {
    deleted,
    switchedOff,
    changed,
    added,
    other,
    affected,
    announcement: lines.length ? `📢 ${ctx.heading} – Änderung an besetzten Slots\n${lines.join('\n')}` : '',
  }
}

/** Protokollzeilen eines gespeicherten Reviews (Vergangenheitsform) */
export function reviewLogItems(rv: EditReview): string[] {
  const items = [
    ...rv.deleted.map(x => `Gelöscht: ${x.text.replace(' wird ausgetragen und muss sich neu slotten', ' wurde ausgetragen')}`),
    ...rv.switchedOff.map(x => `Ausgetragen: ${x.text.replace(' wird ausgetragen und muss sich neu slotten', ' wurde ausgetragen')}`),
    ...rv.changed.map(x => `Geändert: ${x.text.replace(' bleibt eingetragen', ' blieb eingetragen')}`),
    ...rv.added.map(x => `Neu: ${x.text}`),
  ]
  if (rv.other) items.push(`${rv.other} weitere Änderung${rv.other === 1 ? '' : 'en'} (Freigabe, Trupp, Reihenfolge)`)
  return items
}
