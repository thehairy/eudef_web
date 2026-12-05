import { berlinDateTimeToUtc } from '@eudef/domain'
import { isCancelledTitle, nameKey, slug } from './parse.ts'
import type { Day } from './parse.ts'
import { mapRecord, type RecordKind } from './records.ts'
import type { MasterData, Origin, PersonnelFilesData, SignupWorkbookData, StagedWeek, WeeklySheetsData } from './staging.ts'

/*
 * Importplan für Personalakten (Dienstakte), Wochenblätter (Uhrzeit, Missionsbauer, archivierte Besetzung,
 * Rückmeldungen) und den Abgleich mit der Missionsanmeldung. Wird von buildPlan aufgerufen und nutzt dessen
 * Namens- und Rollenauflösung.
 */

export type Person = { kind: 'member', callsign: string } | { kind: 'former' } | { kind: 'ignore' } | { kind: 'unknown' }

export interface HistoryContext {
  master: MasterData
  /** Aktive Mitglieder (Callsigns) */
  callsigns: string[]
  /** Auflösung ohne Seiteneffekte */
  lookup: (name: string) => Person
  /** Auflösung wie bei der Mitgliederliste: unbekannte Namen blockieren den Import */
  strict: (name: string, origin: Origin) => Person
  roleSlug: (name: string) => string | null
  /** Rang laut Mitgliederliste und Laufbahn je Callsign */
  memberRank: Map<string, { rank: string | null, career: string | null, lastPromotionOn: Day | null }>
  count: (key: string, n?: number) => void
  warn: (text: string) => void
  note: (text: string) => void
}

/* ---------- Personalakten ---------- */

export interface PlannedRecord {
  callsign: string
  date: Day
  kind: RecordKind
  text: string
  comment: string | null
  byCallsign: string | null
  byName: string
  importRef: string
}

export interface PlannedFileFacts {
  callsign: string
  /** Letzter Eintritt bzw. Wiedereintritt */
  joinedOn: Day | null
  /** Letzte Beförderung oder Degradierung */
  lastPromotionOn: Day | null
  /** Rang nach der letzten Beförderung oder Degradierung */
  rank: string | null
}

export const RECORD_REF_PREFIX = 'Personalakten 2.0!'

export function planPersonnelFiles(ctx: HistoryContext, data: PersonnelFilesData): { records: PlannedRecord[], facts: PlannedFileFacts[] } {
  for (const n of data.notes) ctx.note(n)
  const careers = new Set(ctx.master.careers.map(c => c.name))
  const byFile = new Map<string, { sheet: string, entries: PlannedRecord[] }>()
  const records: PlannedRecord[] = []

  for (const f of data.files) {
    if (f.closedOn) {
      ctx.count('Personalakten geschlossen (nicht importiert)')
      continue
    }
    const who = ctx.strict(f.name, f.origin)
    if (who.kind === 'former' || who.kind === 'ignore') {
      ctx.count('Personalakten offen, aber ausgeschieden bzw. Sperrliste (nicht importiert)')
      continue
    }
    if (who.kind !== 'member') continue
    const earlier = byFile.get(who.callsign)
    if (earlier) ctx.warn(`Personalakte ${f.sheet} („${f.name}“) gehört wie Akte ${earlier.sheet} zu ${who.callsign}; beide werden übernommen`)
    const list = earlier?.entries ?? []
    byFile.set(who.callsign, { sheet: earlier ? `${earlier.sheet}+${f.sheet}` : f.sheet, entries: list })

    // Neue Akten sind Kopien der Vorlage („Eintritt“, „Beförderung zum Jäger“) ohne Datum und Eintragenden
    const real = f.entries.filter(e => e.date || e.by || e.comment || e.penalty)
    if (!real.length) ctx.warn(`Personalakte ${f.sheet} (${who.callsign}) enthält nur die Vorlage, keine Einträge`)
    for (const e of real) {
      if (!e.date) {
        ctx.warn(`Personalakte ${f.sheet} (${who.callsign}): Eintrag ohne Datum verworfen (${e.origin}: ${[e.action, e.text, e.target].filter(Boolean).join(' ') || '–'})`)
        continue
      }
      const m = mapRecord(e, careers)
      if (m.unknownAction) ctx.warn(`Personalakte ${e.origin}: unbekannte Aktion „${e.action}“, übernommen als „Sonstiges“`)
      const by = e.by ? ctx.lookup(e.by) : null
      const rec: PlannedRecord = {
        callsign: who.callsign,
        date: e.date,
        kind: m.kind,
        text: m.text,
        comment: m.comment,
        byCallsign: by?.kind === 'member' ? by.callsign : null,
        byName: e.by,
        importRef: RECORD_REF_PREFIX + e.origin,
      }
      list.push(rec)
      records.push(rec)
    }
  }

  const withFile = new Set(byFile.keys())
  const missing = ctx.callsigns.filter(c => !withFile.has(c))
  if (missing.length) ctx.warn(`Ohne offene Personalakte (Dienstakte bleibt leer): ${missing.join(', ')}`)

  /* Eckdaten aus der Akte; Abweichungen zur Mitgliederliste in den Bericht */
  const facts: PlannedFileFacts[] = []
  const rankDiffs: string[] = []
  const promoDiffs: string[] = []
  for (const [callsign, { entries }] of byFile) {
    const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date))
    const joins = sorted.filter(r => r.kind === 'EINTRITT' || r.kind === 'WIEDERAUFNAHME')
    const promos = sorted.filter(r => r.kind === 'BEFÖRDERUNG' || r.kind === 'DEGRADIERUNG')
    const lastPromo = promos.at(-1) ?? null
    const rank = lastPromo ? lastPromo.text.replace(/^(Beförderung|Degradierung) zum\s*/, '').trim() || null : null
    facts.push({ callsign, joinedOn: joins.at(-1)?.date ?? null, lastPromotionOn: lastPromo?.date ?? null, rank })
    const list = ctx.memberRank.get(callsign)
    if (list && rank && list.rank && slug(list.rank) !== slug(rank)) rankDiffs.push(`${callsign}: Akte „${rank}“ (${lastPromo!.date}), Mitgliederliste „${list.rank}“`)
    if (list && lastPromo && list.lastPromotionOn && list.lastPromotionOn !== lastPromo.date) promoDiffs.push(`${callsign}: Akte ${lastPromo.date}, Mitgliederliste ${list.lastPromotionOn}`)
  }
  if (rankDiffs.length) ctx.warn(`Rang laut Akte weicht von der Mitgliederliste ab (${rankDiffs.length}); übernommen wird der Rang der Mitgliederliste:\n${rankDiffs.map(d => `  - ${d}`).join('\n')}`)
  if (promoDiffs.length) ctx.warn(`Letzte Beförderung laut Akte weicht von der Mitgliederliste ab (${promoDiffs.length}); übernommen wird das spätere Datum:\n${promoDiffs.map(d => `  - ${d}`).join('\n')}`)
  ctx.count('Personalakten übernommen', byFile.size)
  ctx.count('Akteneinträge', records.length)
  return { records, facts }
}

/* ---------- Wochenblätter ---------- */

/** Kennzeichen der Wochenblätter (Legende im Blatt). Unbekannte (z. B. „F“) gelten nicht als „nicht erschienen“. */
export const MARK_LABELS: Readonly<Record<string, string>> = {
  A: 'anwesend',
  E: 'entschuldigt, fehlend',
  U: 'ferngeblieben',
  N: 'nachgejoint',
  X: 'manuell eingetragen',
  Ü: 'Check durch AP überschrieben',
  V: 'Vorplanung',
  W: 'wird für die Mission benötigt',
}

/** Wie ein Kennzeichen den Slot bewertet: nicht erschienen (E, U), keine Besetzung (V, W), sonst besetzt */
export function markKind(mark: string): 'noShow' | 'planning' | 'filled' {
  if (mark === 'E' || mark === 'U') return 'noShow'
  if (mark === 'V' || mark === 'W') return 'planning'
  return 'filled'
}

/** Spieler-Zellen, die keine Person sind */
export const PLACEHOLDER = /voll|spieler|^[-–—./]+$|benötigt|vakant|besetzt|^frei$|^offen$|^x{2,}$|^\?+$|^tbd$|^\(.*\)$|^#/i

export interface PlannedAarSlot {
  groupName: string
  groupSort: number
  roleSlug: string | null
  roleName: string
  callsign: string | null
  displayName: string
  noShow: boolean
  buddyTeam: number | null
  sort: number
  mark: string
}

export type SignupStatus = 'yes' | 'later' | 'no' | 'reserve' | 'leave'

export interface PlannedWeek {
  eventNo: number
  sheet: string
  /** Titel laut Wochenblatt */
  title: string
  startsAt: Date | null
  endsAt: Date | null
  builderCallsign: string | null
  builderName: string
  notes: string[]
  slots: PlannedAarSlot[]
  signups: { callsign: string, status: SignupStatus, comment: string }[]
}

const STATUS: Record<string, SignupStatus> = {
  ja: 'yes',
  nein: 'no',
  spater: 'later',
  reserve: 'reserve',
  urlaub: 'leave',
  abgemeldet: 'no',
}

/** Status einer Rückmeldung („Ja“, „Später“, „Urlaub“ …) oder null */
export function signupStatusOf(status: string): SignupStatus | null {
  return STATUS[slug(status)] ?? null
}

/** Ähnlichkeit zweier Titel: 3 gleich, 2 einer enthält den anderen, 1 gemeinsames Wort ab 4 Zeichen, 0 nichts */
export function titleScore(a: string, b: string): number {
  const sa = slug(a)
  const sb = slug(b)
  if (!sa || !sb) return 0
  if (sa === sb) return 3
  if (sa.includes(sb) || sb.includes(sa)) return 2
  const words = (s: string) => new Set(s.toLowerCase().split(/[^a-zäöüß0-9]+/).filter(w => w.length >= 4 && w !== 'operation'))
  const wb = words(b)
  return [...words(a)].some(w => wb.has(w)) ? 1 : 0
}

function toUtc(date: Day, time: string | null): Date | null {
  if (!time) return null
  try {
    return berlinDateTimeToUtc(date, time)
  }
  catch {
    return null
  }
}

export interface OperationRef { eventNo: number, date: Day, title: string, participants: Set<string> }

export function planWeeks(ctx: HistoryContext, data: WeeklySheetsData, operations: OperationRef[]): { weeks: PlannedWeek[], unknownNames: Map<string, Origin[]>, markStats: Map<string, { slots: number, participated: number }> } {
  for (const n of data.notes) ctx.note(n)
  const unknownNames = new Map<string, Origin[]>()
  const unknown = (name: string, origin: Origin) => {
    const list = unknownNames.get(name) ?? []
    if (list.length < 3) list.push(origin)
    unknownNames.set(name, list)
  }
  const resolve = (name: string, origin: Origin): string | null => {
    const p = ctx.lookup(name)
    if (p.kind === 'member') return p.callsign
    if (p.kind === 'unknown') unknown(name, origin)
    return null
  }

  /* Wochenblatt → Einsatz aus „OPs 24“ (gleiches Datum, ähnlichster Titel) */
  const byDate = new Map<string, OperationRef[]>()
  for (const op of operations) byDate.set(op.date, [...(byDate.get(op.date) ?? []), op])
  const chosen = new Map<number, { week: StagedWeek, score: number }>()
  const unmatched: string[] = []
  for (const w of data.weeks) {
    if (!w.date) {
      unmatched.push(`${w.sheet} „${w.title}“: kein Datum`)
      continue
    }
    let candidates = (byDate.get(w.date) ?? []).map(op => ({ op, score: titleScore(w.title, op.title) })).sort((a, b) => b.score - a.score)
    // Verschoben: gleicher Titel bis zu drei Tage daneben
    if (!candidates.length) {
      const near = operations.filter(op => Math.abs(Date.parse(op.date) - Date.parse(w.date!)) <= 3 * 864e5)
        .map(op => ({ op, score: titleScore(w.title, op.title) })).filter(c => c.score >= 2)
      if (near.length === 1) {
        candidates = near
        ctx.warn(`Wochenblatt ${w.sheet} „${w.title}“ (${w.date}) zugeordnet zu „${near[0]!.op.title}“ am ${near[0]!.op.date} (laut „OPs 24“ verschoben)`)
      }
    }
    const cancelled = /ausgefallen/i.test(w.state)
    // Abgebrochener Einsatz: In „OPs 24“ heißt die Spalte „Ausgefallen …“, das Wochenblatt trägt den echten Titel.
    // Ohne Titeltreffer gilt die einzige „Ausgefallen“-Spalte des Tages als Paar.
    const cancelledCols = candidates.filter(c => isCancelledTitle(c.op.title))
    const cancelledPair = cancelled && (candidates[0]?.score ?? 0) < 1 && cancelledCols.length === 1
    const best = cancelledPair ? cancelledCols[0] : candidates[0]
    if (!best || (candidates.length > 1 && best.score === 0 && !cancelledPair) || (cancelled && best.score < 1 && !cancelledPair)) {
      unmatched.push(`${w.sheet} ${w.date} „${w.title}“${w.state ? ` (${w.state})` : ''}: ${best ? `am selben Tag nur „${candidates.map(c => c.op.title).join('“, „')}“` : 'kein Einsatz an diesem Tag in „OPs 24“'}`)
      continue
    }
    if (best.score === 0 && !cancelledPair) ctx.warn(`Wochenblatt ${w.sheet} „${w.title}“ zugeordnet zu „${best.op.title}“ (${w.date}, einziger Einsatz an diesem Tag, anderer Titel)`)
    const prev = chosen.get(best.op.eventNo)
    if (prev && prev.score >= best.score) {
      unmatched.push(`${w.sheet} ${w.date} „${w.title}“: Einsatz schon durch ${prev.week.sheet} belegt`)
      continue
    }
    if (prev) unmatched.push(`${prev.week.sheet}: Einsatz an ${w.sheet} vergeben (passenderer Titel)`)
    chosen.set(best.op.eventNo, { week: w, score: best.score })
  }
  if (unmatched.length) ctx.warn(`Wochenblätter ohne Einsatz (${unmatched.length}), nicht übernommen:\n${unmatched.map(u => `  - ${u}`).join('\n')}`)

  const markStats = new Map<string, { slots: number, participated: number }>()
  const weeks: PlannedWeek[] = []
  const statusUnknown = new Map<string, number>()
  for (const [eventNo, { week: w }] of chosen) {
    const op = operations.find(o => o.eventNo === eventNo)!
    const startsAt = toUtc(op.date, w.start)
    let endsAt = toUtc(op.date, w.end)
    if (startsAt && endsAt && endsAt <= startsAt) endsAt = new Date(endsAt.getTime() + 864e5)
    if (startsAt && endsAt && endsAt.getTime() === startsAt.getTime()) endsAt = null

    const builderRaw = w.builder.trim()
    const builderCallsign = builderRaw ? resolveQuiet(ctx, builderRaw) : null

    const slots: PlannedAarSlot[] = []
    const taken = new Set<string>()
    w.slots.forEach((s, i) => {
      const placeholder = !s.player || markKind(s.mark) === 'planning' || PLACEHOLDER.test(s.player)
      let callsign: string | null = null
      let displayName = s.player
      if (!placeholder) {
        callsign = resolve(s.player, s.origin)
        if (callsign) {
          displayName = ''
          if (taken.has(callsign)) {
            ctx.count('Wochenblätter: doppelte Slots einer Person (als Name übernommen)')
            displayName = callsign
            callsign = null
          }
          else {
            taken.add(callsign)
          }
        }
        else {
          // Ehemalige und Unbekannte: wie bei „OPs 24“ ohne Personendatensatz
          displayName = 'Ehemaliges Mitglied'
        }
        const stat = markStats.get(s.mark || '–') ?? { slots: 0, participated: 0 }
        stat.slots++
        if (callsign && op.participants.has(callsign)) stat.participated++
        markStats.set(s.mark || '–', stat)
      }
      slots.push({
        groupName: s.group.slice(0, 128),
        groupSort: s.groupSort,
        roleSlug: ctx.roleSlug(s.role),
        roleName: s.role.slice(0, 64),
        callsign,
        displayName: displayName.slice(0, 64),
        noShow: !placeholder && markKind(s.mark) === 'noShow',
        buddyTeam: s.buddyTeam,
        sort: i,
        mark: s.mark,
      })
    })

    const signups: PlannedWeek['signups'] = []
    const answered = new Set<string>()
    for (const r of w.responses) {
      const status = STATUS[slug(r.status)]
      if (!status) {
        if (r.status) statusUnknown.set(r.status, (statusUnknown.get(r.status) ?? 0) + 1)
        continue
      }
      if (PLACEHOLDER.test(r.name)) continue
      const callsign = resolve(r.name, r.origin)
      if (!callsign) {
        ctx.count('Rückmeldungen Ehemaliger/Unbekannter (nicht übernommen)')
        continue
      }
      if (answered.has(callsign)) continue
      answered.add(callsign)
      const comment = r.status === 'Abgemeldet' ? ['Abgemeldet', r.comment].filter(Boolean).join(': ') : r.comment
      signups.push({ callsign, status, comment: comment.slice(0, 512) })
    }

    weeks.push({
      eventNo,
      sheet: w.sheet,
      title: w.title,
      startsAt,
      endsAt,
      builderCallsign,
      builderName: builderCallsign ? '' : builderRaw.slice(0, 64),
      notes: w.remarks.map(r => r.slice(0, 500)),
      slots,
      signups,
    })
  }
  if (statusUnknown.size) ctx.note(`Wochenblätter: Rückmeldungen ohne verwertbaren Status nicht übernommen: ${[...statusUnknown].map(([k, v]) => `„${k}“ ${v}×`).join(', ')}`)
  ctx.count('Wochenblätter übernommen', weeks.length)
  ctx.count('Archivierte Slots (AAR)', weeks.reduce((n, w) => n + w.slots.length, 0))
  ctx.count('Rückmeldungen', weeks.reduce((n, w) => n + w.signups.length, 0))
  return { weeks: weeks.sort((a, b) => a.eventNo - b.eventNo), unknownNames, markStats }
}

function resolveQuiet(ctx: HistoryContext, name: string): string | null {
  const p = ctx.lookup(name)
  return p.kind === 'member' ? p.callsign : null
}

/* ---------- Missionsanmeldung: nur Abgleich ---------- */

export function checkSignupWorkbook(ctx: HistoryContext, data: SignupWorkbookData, orgUnits: MasterData['orgUnits']): string[] {
  const out: string[] = [...data.notes]
  const keyOf = (n: string) => {
    const p = ctx.lookup(n)
    return p.kind === 'member' ? p.callsign : null
  }

  /* Live-Mitgliederliste gegen den Export der Mitgliederliste */
  if (data.liveMembers.length) {
    const live = new Set(data.liveMembers.filter(n => ctx.lookup(n).kind !== 'ignore').map(n => keyOf(n) ?? n))
    const ours = new Set(ctx.callsigns)
    const onlyLive = [...live].filter(n => !ours.has(n))
    const onlyOurs = [...ours].filter(n => !live.has(n))
    out.push(`„Daten Liste 2.0“ (Live-Mitgliederliste): ${data.liveMembers.length} Namen, Export der Mitgliederliste: ${ctx.callsigns.length}.`)
    if (onlyLive.length) out.push(`Nur in der Live-Liste (fehlen im Export, neuen Export der Originaldatei ablegen): ${onlyLive.join(', ')}`)
    if (onlyOurs.length) out.push(`Nur im Export der Mitgliederliste: ${onlyOurs.join(', ')}`)
  }

  /* OEs gegen die Organisation der Demo */
  const demoOf = new Map<string, string>()
  for (const u of orgUnits) for (const m of u.members) demoOf.set(nameKey(m), u.name)
  const diffs: string[] = []
  let compared = 0
  for (const u of data.units) {
    for (const n of u.members) {
      const callsign = keyOf(n)
      if (!callsign) {
        diffs.push(`„${n}“ (${u.name}) ist kein aktives Mitglied`)
        continue
      }
      compared++
      const demo = demoOf.get(nameKey(callsign))
      if (!demo) diffs.push(`${callsign}: Missionsanmeldung „${u.name}“, Demo ohne OE`)
      else if (!sameUnit(u.name, demo)) diffs.push(`${callsign}: Missionsanmeldung „${u.name}“, Demo „${demo}“`)
    }
  }
  if (data.units.length) {
    out.push(`OEs: ${data.units.length} Blöcke, ${compared} Mitglieder verglichen (übernommen wird die Organisation der Demo).`)
    if (diffs.length) out.push(`Abweichungen OEs (${diffs.length}):\n${diffs.map(d => `  - ${d}`).join('\n')}`)
    else out.push('OEs stimmen mit der Demo überein.')
  }

  /* Slotbezeichnung gegen den Rollenkatalog */
  if (data.slotNames.length) {
    const areaName = new Map(ctx.master.areas.map(a => [a.code, a.name]))
    const missing: string[] = []
    const area: string[] = []
    for (const s of data.slotNames) {
      const sl = ctx.roleSlug(s.role)
      const role = sl ? ctx.master.roles.find(r => r.slug === sl) : null
      if (!role) {
        missing.push(`„${s.role}“ (${s.origin})`)
        continue
      }
      const demoArea = areaName.get(role.area) ?? role.area
      if (s.area && !slug(demoArea).startsWith(slug(s.area)) && !slug(s.area).startsWith(slug(demoArea))) area.push(`${role.name}: Sheet „${s.area}“, Demo „${demoArea}“`)
    }
    out.push(`Slotbezeichnung: ${data.slotNames.length} Slots verglichen mit dem Rollenkatalog der Demo.`)
    if (missing.length) out.push(`Nicht im Rollenkatalog: ${missing.join(', ')}`)
    if (area.length) out.push(`Anderer Bereich:\n${area.map(d => `  - ${d}`).join('\n')}`)
  }
  return out
}

/** „2. Organisationseinheit I“ ~ „2. OE“; „Reserve“ ~ „Reserve“ */
function sameUnit(sheet: string, demo: string): boolean {
  const num = (s: string) => /^(\d+)\./.exec(s)?.[1] ?? null
  const a = num(sheet)
  const b = num(demo)
  if (a && b) return a === b
  return slug(sheet).startsWith(slug(demo)) || slug(demo).startsWith(slug(sheet))
}
