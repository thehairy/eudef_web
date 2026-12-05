import { eventTypeFromTitle, slug } from './parse.ts'
import type { Day, EventType } from './parse.ts'
import { PLACEHOLDER, type HistoryContext, type SignupStatus, signupStatusOf } from './resolve-history.ts'
import type { Origin, SignupWorkbookData, StagedPreplan, StagedWeek } from './staging.ts'

/*
 * Geplante Missionen aus den Slotblättern der Missionsanmeldung („KW49 Sa“, „KW50Fr“ …): nur Blätter mit Datum ab heute.
 * Das Datum des Blatts wird mit der „Missionsvorplanung“ (KW + Wochentag) abgeglichen; bei Widerspruch gilt die Vorplanung.
 * Kennzeichen „V“ = Slot nicht vorgesehen (→ „bei Bedarf“, ganze Gruppe „V“ → Gruppe aus). Platzhalter in der Spieler-Spalte
 * („wenn benötigt“, „Bravo voll“ …) werden zur Slot-Notiz. Mitglieder werden eingeteilt, Gäste und Unbekannte nicht.
 */

export interface PlannedMissionSlot {
  /** Rollen-Schlüssel aus dem Katalog; null = Rolle fehlt im Katalog (wird angelegt, siehe newRoles) */
  roleSlug: string | null
  roleName: string
  buddyTeam: number | null
  /** Kennzeichen „V“: laut Missionsanmeldung nicht vorgesehen */
  closed: boolean
  /** Platzhalter aus der Spieler-Spalte */
  note: string
  /** Eingeteiltes Mitglied */
  callsign: string | null
}

export interface PlannedMissionGroup { name: string, slots: PlannedMissionSlot[] }

export interface PlannedMission {
  /** Kennung für den wiederholten Import: „Missionsanmeldung:<Datum>“ */
  key: string
  sheet: string
  title: string
  type: EventType
  date: Day
  start: string
  end: string
  mapName: string
  /** Hauptzeus zuerst */
  zeus: string[]
  builderCallsign: string | null
  groups: PlannedMissionGroup[]
  signups: { callsign: string, status: SignupStatus, comment: string }[]
}

export interface PlannedMissionsPlan {
  missions: PlannedMission[]
  /** Rollen, die der Katalog nicht kennt: werden mit Bereich (Kürzel) angelegt */
  newRoles: { name: string, area: string }[]
  /** Spieler-Einträge, die kein aktives Mitglied sind (bleiben unbelegt) */
  guests: Map<string, Origin[]>
  /** Blätter, die nicht übernommen werden (vergangen, ohne Datum) */
  skipped: string[]
}

export const PLANNED_KEY_PREFIX = 'Missionsanmeldung:'

/** Weitere Platzhalter der Missionsanmeldung: „ignorieren“, „Zusatzschütze“, „Alpha >5“, Zählerstände */
const PLANNED_PLACEHOLDER = /ignorieren|zusatz|>|<|^\d+$|wenn|bei genug/i

const WEEKDAY: Record<string, number> = { so: 0, mo: 1, di: 2, mi: 3, do: 4, fr: 5, sa: 6 }

/** „KW50Fr“, „KW 50FR“, „KW 49 SA“, „KW 01 2026“ → Woche und Wochentag (falls genannt) */
export function weekLabel(label: string): { week: number, weekday: number | null } | null {
  const m = /^KW\s*(\d{1,2})\s*(Mo|Di|Mi|Do|Fr|Sa|So)?\b/i.exec(label.trim())
  if (!m) return null
  return { week: Number(m[1]), weekday: m[2] ? WEEKDAY[m[2].toLowerCase()]! : null }
}

const dayDiff = (a: Day, b: Day) => Math.round((Date.parse(a) - Date.parse(b)) / 864e5)
const weekdayOf = (d: Day) => new Date(`${d}T12:00:00Z`).getUTCDay()

/** Passende Zeile der Vorplanung: gleiche KW, gleicher Wochentag (falls bekannt), Datum am nächsten am Blatt-Datum bzw. an heute */
function preplanFor(w: StagedWeek, rows: StagedPreplan[], today: Day): StagedPreplan | null {
  const label = weekLabel(w.sheet)
  if (!label) return null
  const near = w.date ?? today
  const candidates = rows.filter((r) => {
    const l = weekLabel(r.week)
    if (!l || l.week !== label.week || !r.date) return false
    const wd = l.weekday ?? (r.weekday ? WEEKDAY[r.weekday.slice(0, 2).toLowerCase()] ?? null : null)
    return label.weekday === null || wd === null || wd === label.weekday
  }).sort((a, b) => Math.abs(dayDiff(a.date!, near)) - Math.abs(dayDiff(b.date!, near)))
  const best = candidates[0]
  return best && Math.abs(dayDiff(best.date!, near)) <= 14 ? best : null
}

export function planPlannedMissions(ctx: HistoryContext, data: SignupWorkbookData, today: Day): PlannedMissionsPlan {
  const guests = new Map<string, Origin[]>()
  const guest = (name: string, origin: Origin) => {
    const list = guests.get(name) ?? []
    if (list.length < 3) list.push(origin)
    guests.set(name, list)
  }
  const member = (name: string): string | null => {
    const p = ctx.lookup(name)
    return p.kind === 'member' ? p.callsign : null
  }
  const areaOfSlotName = new Map(data.slotNames.map(n => [slug(n.role), n.area]))
  const areaCode = (name: string): string | null => {
    const s = slug(name)
    if (!s) return null
    return ctx.master.areas.find(a => slug(a.code) === s || slug(a.name) === s)?.code
      ?? ctx.master.areas.find(a => slug(a.name).startsWith(s))?.code ?? null
  }
  const newRoles = new Map<string, { name: string, area: string }>()
  const skipped: string[] = []
  const missions: PlannedMission[] = []
  const usedDates = new Set<string>()

  for (const w of data.weeks) {
    const pre = preplanFor(w, data.preplan, today)
    let date = w.date
    if (pre?.date && pre.date !== w.date) {
      const label = weekLabel(w.sheet)
      const sheetFits = w.date && label?.weekday != null && weekdayOf(w.date) === label.weekday && Math.abs(dayDiff(w.date, pre.date)) < 7
      if (!sheetFits) {
        ctx.warn(`Missionsanmeldung ${w.sheet} „${w.title}“: Datum laut Blatt ${w.date ?? '–'}, laut „Missionsvorplanung“ ${pre.date} (${pre.origin}); übernommen ${pre.date}`)
        date = pre.date
      }
    }
    if (!date) {
      skipped.push(`${w.sheet} „${w.title}“: kein Datum`)
      continue
    }
    if (date < today) {
      skipped.push(`${w.sheet} ${date} „${w.title}“: vergangen`)
      continue
    }
    if (usedDates.has(date)) {
      ctx.warn(`Missionsanmeldung ${w.sheet} „${w.title}“: am ${date} gibt es schon ein Slotblatt, nicht übernommen`)
      continue
    }
    usedDates.add(date)

    const zeus: string[] = []
    for (const n of w.contact.split(/\s*(?:\/|,|&|\+|\bund\b)\s*/i).map(x => x.trim()).filter(Boolean)) {
      const c = member(n)
      if (c && !zeus.includes(c)) zeus.push(c)
      else if (!c) ctx.warn(`Missionsanmeldung ${w.sheet}: Ansprechpartner „${n}“ ist kein aktives Mitglied (nicht als Zeus eingetragen)`)
    }
    const builderCallsign = w.builder ? member(w.builder.split(/\s*(?:\/|,|&)\s*/)[0] ?? '') : null
    if (!zeus.length && builderCallsign) zeus.push(builderCallsign)
    if (!zeus.length) ctx.warn(`Missionsanmeldung ${w.sheet}: kein Hauptzeus erkennbar`)

    const groups: PlannedMissionGroup[] = []
    const taken = new Set<string>()
    for (const x of w.slots) {
      let g = groups.find(y => y.name === x.group)
      if (!g) groups.push(g = { name: x.group, slots: [] })
      const roleSlug = ctx.roleSlug(x.role)
      if (!roleSlug && !newRoles.has(slug(x.role))) {
        const area = areaCode(areaOfSlotName.get(slug(x.role)) ?? '') ?? 'MSupp'
        newRoles.set(slug(x.role), { name: x.role.trim().slice(0, 64), area })
      }
      const player = x.player.trim()
      const placeholder = !player || PLACEHOLDER.test(player) || PLANNED_PLACEHOLDER.test(player)
      let callsign: string | null = null
      if (!placeholder) {
        callsign = member(player)
        if (!callsign) {
          guest(player, x.origin)
        }
        else if (taken.has(callsign)) {
          ctx.warn(`Missionsanmeldung ${w.sheet}: ${callsign} steht doppelt in der Slotliste (${x.origin}), zweiter Slot bleibt frei`)
          callsign = null
        }
        else {
          taken.add(callsign)
        }
      }
      g.slots.push({
        roleSlug,
        roleName: x.role.trim().slice(0, 64),
        buddyTeam: x.buddyTeam && x.buddyTeam <= 5 ? x.buddyTeam : null,
        closed: x.mark === 'V',
        note: placeholder && player ? player.slice(0, 120) : '',
        callsign,
      })
    }

    const signups: PlannedMission['signups'] = []
    const answered = new Set<string>()
    for (const r of w.responses) {
      const status = signupStatusOf(r.status)
      if (!status) continue
      const c = member(r.name)
      if (!c || answered.has(c)) continue
      answered.add(c)
      signups.push({ callsign: c, status, comment: r.comment.slice(0, 512) })
    }

    const start = w.start ?? '19:00'
    missions.push({
      key: `${PLANNED_KEY_PREFIX}${date}`,
      sheet: w.sheet,
      title: w.title.trim().slice(0, 255) || pre?.title || w.sheet,
      type: eventTypeFromTitle(w.title),
      date,
      start,
      end: w.end ?? '23:00',
      mapName: (w.mapName && !/^karte$/i.test(w.mapName) ? w.mapName : pre?.mapName ?? '').slice(0, 128),
      zeus,
      builderCallsign,
      groups: groups.filter(g => g.slots.length),
      signups,
    })
  }
  ctx.count('Geplante Missionen (Missionsanmeldung)', missions.length)
  return { missions: missions.sort((a, b) => a.date.localeCompare(b.date)), newRoles: [...newRoles.values()], guests, skipped }
}
