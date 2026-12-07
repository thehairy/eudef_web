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
  /** Für die Anzeige nach Teams: Schlüssel und Kurzname des Teams, Rollenname, eingetragener Spieler */
  groupKey: string
  group: string
  role: string
  who: string
}

/** Eine der „weiteren Änderungen“, dem Team zugeordnet (Freigabe, Trupp, Reihenfolge, Team-Einstellungen) */
export interface ReviewNote {
  groupKey: string
  group: string
  text: string
}

export interface EditReview {
  deleted: ReviewItem[]
  /** Besetzte Slots in Gruppen, die auf „Aus“ gestellt werden: die Spieler werden ausgetragen */
  switchedOff: ReviewItem[]
  changed: ReviewItem[]
  added: ReviewItem[]
  /** Weitere Änderungen (Freigabe, Trupp, Reihenfolge, Bedingung) */
  other: number
  /** Dieselben weiteren Änderungen einzeln, je Team */
  notes: ReviewNote[]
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
  const notes: ReviewNote[] = []
  const note = (g: GroupDef, text: string) => notes.push({ groupKey: g.key, group: groupShortName(g.name), text })
  const item = (g: GroupDef, roleId: number, occ: number | null, text: string, change?: string): ReviewItem => ({
    label: lbl(g, roleId), occupant: occ, text, ...(change ? { change } : {}),
    groupKey: g.key, group: groupShortName(g.name), role: ctx.roleName(roleId), who: occ !== null ? ctx.memberName(occ) : '',
  })

  for (const [id, o] of B) {
    const os = o.g.slots[o.i]!
    const n = N.get(id)
    const label = lbl(o.g, os.roleId)
    const who = o.occ !== null ? ctx.memberName(o.occ) : ''
    if (!n) {
      deleted.push(item(o.g, os.roleId, o.occ, label + (o.occ !== null ? ` – ${who} wird ausgetragen und muss sich neu slotten` : ' (frei)')))
      continue
    }
    const ns = n.g.slots[n.i]!
    if (o.occ !== null && n.g.mode === 'off') {
      switchedOff.push(item(o.g, os.roleId, o.occ, `${label} – Gruppe ausgeschaltet, ${who} wird ausgetragen und muss sich neu slotten`))
      continue
    }
    const ch: string[] = []
    if (os.roleId !== ns.roleId) ch.push(`Rolle ${ctx.roleName(os.roleId)} → ${ctx.roleName(ns.roleId)}`)
    if (os.areaId !== ns.areaId) ch.push(`Bereich ${ctx.areaName(os.areaId)} → ${ctx.areaName(ns.areaId)}`)
    const moved = n.g.key !== o.g.key
    if (ch.length && o.occ !== null) {
      changed.push(item(o.g, os.roleId, o.occ, `${label}: ${ch.join(', ')} – ${who} bleibt eingetragen`, ch.join(', ')))
      continue
    }
    const what = [
      ...ch,
      ...(moved ? [`verschoben nach ${groupShortName(n.g.name)}`] : []),
      ...(JSON.stringify(os.condition) !== JSON.stringify(ns.condition) ? ['Bedingung'] : []),
      ...(os.squadKey !== ns.squadKey ? ['Trupp'] : []),
      ...(os.fixedMemberId !== ns.fixedMemberId ? ['fester Inhaber'] : []),
      ...(os.note !== ns.note ? ['Kommentar'] : []),
      ...(os.buddyTeam !== ns.buddyTeam ? ['Buddyteam'] : []),
      ...(os.dlcIds.join() !== ns.dlcIds.join() ? ['DLC'] : []),
    ]
    if (what.length) {
      other++
      note(n.g, `${ctx.roleName(ns.roleId)}: ${what.join(', ')}`)
    }
  }
  for (const g of next) {
    const bg = base.find(x => x.key === g.key)
    if (bg) {
      const cur = g.slots.map(s => s.id).filter(id => id && B.has(id))
      const old = bg.slots.map(s => s.id).filter(id => id && N.has(id))
      if (cur.join() !== old.join()) {
        other++
        note(g, 'Reihenfolge der Slots')
      }
      const team = [
        ...(bg.name !== g.name ? [`Name (vorher ${groupShortName(bg.name)})`] : []),
        ...(bg.note !== g.note ? ['Hinweis'] : []),
        ...(bg.side !== g.side ? [`Seite ${bg.side} → ${g.side}`] : []),
        ...(bg.mode !== g.mode ? ['Freigabe des Teams'] : []),
        ...(JSON.stringify(bg.squads) !== JSON.stringify(g.squads) ? ['Trupps'] : []),
      ]
      if (team.length) {
        other++
        note(g, `Team: ${team.join(', ')}`)
      }
    }
    else {
      other++
      note(g, 'Team neu angelegt')
    }
    for (const s of g.slots) if (!s.id || !B.has(s.id)) added.push(item(g, s.roleId, null, lbl(g, s.roleId)))
  }
  for (const g of base) {
    if (!next.some(x => x.key === g.key) && !g.slots.length) {
      other++
      note(g, 'Team entfernt')
    }
  }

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
    notes,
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
