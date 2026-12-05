import { berlinDate, deriveUnlock, formatLevels, parseLevels, type UnlockCode } from '@eudef/domain'
import { eventTypeFromTitle, isCancelledTitle, nameKey, slug } from './parse.ts'
import type { Day, EventType, UnlockLevel } from './parse.ts'
import { checkSignupWorkbook, planPersonnelFiles, planWeeks, type HistoryContext, type PlannedFileFacts, type PlannedRecord, type PlannedWeek } from './resolve-history.ts'
import { planPlannedMissions, type PlannedMissionsPlan } from './resolve-planned.ts'
import type { AliasFile, MasterData, MemberListData, Origin, PersonnelFilesData, SheetTransferFactors, StagedAreaTransfer, SignupWorkbookData, WeeklySheetsData } from './staging.ts'

/**
 * Namensauflösung und Abgleich: macht aus der Zwischenform einen Importplan mit Callsigns, Rollen-Slugs
 * und Bereichscodes. Unbekannte Namen, Rollen, Ränge und Bereiche werden gesammelt; der echte Import
 * läuft erst, wenn keine unbekannten Namen mehr übrig sind.
 */

export const FORMER_MEMBER = 'Ehemaliges Mitglied'

/** Bekannte Tippfehler in Rollennamen der Sheets (keine Personendaten) */
const BUILTIN_ROLE_ALIASES: Record<string, string> = {
  Kompanieührung: 'Kompanieführung',
}

export type NameMatch
  = | { kind: 'member', callsign: string, via: 'name' | 'alias' }
    | { kind: 'former' }
    | { kind: 'ignore' }
    | { kind: 'unknown' }

export class NameResolver {
  private members = new Map<string, string>()
  private aliases = new Map<string, string>()
  private former = new Set<string>()
  private ignored = new Set<string>()

  constructor(activeCallsigns: string[], formerNames: string[], file: AliasFile) {
    for (const c of activeCallsigns) this.members.set(nameKey(c), c)
    for (const [alias, target] of Object.entries(file.aliases ?? {})) this.aliases.set(nameKey(alias), target)
    for (const n of [...formerNames, ...(file.former ?? [])]) this.former.add(nameKey(n))
    for (const n of file.ignore ?? []) this.ignored.add(nameKey(n))
  }

  resolve(name: string): NameMatch {
    const key = nameKey(name)
    if (!key || this.ignored.has(key)) return { kind: 'ignore' }
    const direct = this.members.get(key)
    if (direct) return { kind: 'member', callsign: direct, via: 'name' }
    const alias = this.aliases.get(key)
    if (alias) {
      const target = this.members.get(nameKey(alias))
      if (target) return { kind: 'member', callsign: target, via: 'alias' }
    }
    if (this.former.has(key)) return { kind: 'former' }
    return { kind: 'unknown' }
  }

  /** Aliase, deren Ziel kein aktives Mitglied ist */
  brokenAliases(): string[] {
    return [...this.aliases.entries()].filter(([, t]) => !this.members.has(nameKey(t))).map(([a, t]) => `${a} → ${t}`)
  }
}

/* ---------- Importplan ---------- */

export interface PlannedMember {
  callsign: string
  career: string | null
  rank: { track: string, name: string } | null
  orgUnit: string | null
  /** Eintritt laut Personalakte (letzter Eintritt bzw. Wiedereintritt) */
  joinedOn: Day | null
  lastActiveOn: Day | null
  lastPromotionOn: Day | null
  remark: string
}

export interface PlannedPerson { callsign: string | null, displayName: string }

export interface PlannedOperation {
  eventNo: number
  title: string
  date: Day
  type: EventType
  mapName: string
  durationHours: number | null
  creditHours: number
  zeus: PlannedPerson[]
  /** creditHours: abweichende Gutschrift (0 = in den Sheets nicht gezählt), sonst die des Einsatzes */
  participations: (PlannedPerson & { roleSlug: string | null, roleName: string, area: string, creditHours?: number })[]
}

export interface PlannedTraining {
  title: string
  /** 'training' = besuchte Ausbildung; 'extra' = Ausbildungszeit aus einem Manöver (wie die Buchung im AAR) */
  kind: 'training' | 'extra'
  /** Einsatz gleichen Titels (Manöver), an den die Buchung gehängt wird */
  eventNo: number | null
  date: Day | null
  area: string
  hours: number
  trainer: PlannedPerson | null
  extraTrainers: number
  participants: string[]
}

export interface Issues {
  unknownNames: Map<string, Origin[]>
  unknownRoles: Map<string, Origin[]>
  unknownAreas: Map<string, Origin[]>
  unknownRanks: string[]
  unknownCareers: string[]
  /** Als ausgeschieden erkannte Namen mit Fundstellen (nur für den Bericht) */
  formerNames: Map<string, Origin[]>
  warnings: string[]
}

/** Bedingte Freigabe: `ifLevels` als Liste wie in der DB („X,2“) */
export interface PlannedUnlockRule { ifRoleSlug: string, ifLevels: string, thenLevel: UnlockLevel, thenRoleSlugs: string[] }

export interface ImportPlan {
  master: MasterData
  members: PlannedMember[]
  legacyHours: { callsign: string, area: string, hours: number }[]
  operations: PlannedOperation[]
  trainings: PlannedTraining[]
  unlocks: { callsign: string, roleSlug: string, level: UnlockLevel, source: string }[]
  unlockRules: PlannedUnlockRule[]
  unlockLog: { callsign: string, at: Day | null, data: Record<string, unknown> }[]
  aliases: { alias: string, callsign: string | null, note: string }[]
  /** Dienstakte aus „Personalakten 2.0“ (leer ohne Datei) */
  records: PlannedRecord[]
  fileFacts: PlannedFileFacts[]
  /** Wochenblätter aus „Operationen 24-26“ (leer ohne Datei) */
  weeks: PlannedWeek[]
  /** Namen aus Wochenblättern ohne Zuordnung: blockieren nicht, stehen als „Ehemaliges Mitglied“ */
  weekUnknownNames: Map<string, Origin[]>
  /** Kennzeichen der Slots: wie viele Slots, davon mit Teilnahme in „OPs 24“ */
  markStats: Map<string, { slots: number, participated: number }>
  /** Abgleich mit der Missionsanmeldung (nur Bericht) */
  signupChecks: string[]
  /** Geplante Missionen aus den Slotblättern der Missionsanmeldung (ab heute) */
  planned: PlannedMissionsPlan
  /** Welche Quellen gelesen wurden */
  sources: { personnelFiles: boolean, weeklySheets: boolean, signupWorkbook: boolean }
  /** Bemerkungen, Hinweise der Leser und Zählwerte für den Bericht */
  notes: string[]
  counts: Record<string, number>
  issues: Issues
}

const push = (map: Map<string, Origin[]>, key: string, origin: Origin) => {
  const list = map.get(key) ?? []
  if (list.length < 5) list.push(origin)
  map.set(key, list)
}

export interface ExtraSources {
  personnelFiles?: PersonnelFilesData | null
  weeklySheets?: WeeklySheetsData | null
  signupWorkbook?: SignupWorkbookData | null
  /** Stichtag für geplante Missionen (Europe/Berlin), Standard: heute */
  today?: Day
}

/**
 * Weitergaben wie in der Mitgliederliste: jeder Bereich gibt × 1 an Kern-Infanterie (KI), MSupp nur × Faktor,
 * Führung und Zugführung geben sich gegenseitig den Faktor aus „Liste 2.0“. Fehlt ein Faktor oder ein Bereich,
 * bleibt der jeweilige Wert der Demo.
 */
export function sheetTransfers(master: MasterData, f: SheetTransferFactors, notes: string[]): StagedAreaTransfer[] {
  const codes = new Set(master.areas.map(a => a.code))
  const demo = (from: string, to: string) => master.areaTransfers.find(t => t.from === from && t.to === to)?.factor ?? null
  const KI = 'KI'
  if (!codes.has(KI)) {
    notes.push('Weitergaben: Bereich KI fehlt in der Demo, es gelten die Weitergaben der Demo.')
    return master.areaTransfers
  }
  const out: StagedAreaTransfer[] = []
  for (const a of master.areas) {
    if (a.code === KI) continue
    const factor = a.code === 'MSupp' ? (f.msuppToKi ?? demo('MSupp', KI)) : 1
    if (factor) out.push({ from: a.code, to: KI, factor })
  }
  if (codes.has('Fhr') && codes.has('ZgF')) {
    const fhrToZgf = f.fhrToZgf ?? demo('Fhr', 'ZgF')
    const zgfToFhr = f.zgfToFhr ?? demo('ZgF', 'Fhr')
    if (fhrToZgf) out.push({ from: 'Fhr', to: 'ZgF', factor: fhrToZgf })
    if (zgfToFhr) out.push({ from: 'ZgF', to: 'Fhr', factor: zgfToFhr })
  }
  const key = (t: StagedAreaTransfer) => `${t.from}→${t.to} × ${t.factor}`
  const before = new Set(master.areaTransfers.map(key))
  const changed = out.filter(t => !before.has(key(t)))
  const now = new Set(out.map(key))
  const dropped = master.areaTransfers.filter(t => !now.has(key(t)))
  if (changed.length || dropped.length) notes.push(`Weitergaben laut Mitgliederliste statt Demo: neu ${changed.map(key).join(', ') || '–'}; entfällt ${dropped.map(key).join(', ') || '–'}.`)
  return out
}

export function buildPlan(master: MasterData, list: MemberListData, file: AliasFile, sources: ExtraSources = {}): ImportPlan {
  const issues: Issues = { unknownNames: new Map(), unknownRoles: new Map(), unknownAreas: new Map(), unknownRanks: [], unknownCareers: [], formerNames: new Map(), warnings: [] }
  const notes = [...list.notes]
  const counts: Record<string, number> = {}
  const count = (k: string, n = 1) => {
    counts[k] = (counts[k] ?? 0) + n
  }

  // Testeinträge zuerst aussortieren, damit sie nicht als Mitglied angelegt werden
  const ignored = new Set((file.ignore ?? []).map(nameKey))
  const activeRows = list.members.filter((m) => {
    if (ignored.has(nameKey(m.name))) {
      count('Mitglieder verworfen (Sperrliste)')
      return false
    }
    return true
  })
  // Namen geschlossener Personalakten gelten wie „Ausg. Spieler“ als ausgeschieden
  const closedFiles = (sources.personnelFiles?.files ?? []).filter(f => f.closedOn).map(f => f.name)
  const resolver = new NameResolver(activeRows.map(m => m.name), [...list.formerNames, ...closedFiles], file)
  for (const a of resolver.brokenAliases()) issues.warnings.push(`Alias zeigt auf kein aktives Mitglied: ${a}`)

  const person = (name: string, origin: Origin): PlannedPerson | null => {
    const m = resolver.resolve(name)
    switch (m.kind) {
      case 'member':
        if (m.via === 'alias') count('Namen über Alias aufgelöst')
        return { callsign: m.callsign, displayName: '' }
      case 'former':
        push(issues.formerNames, name, origin)
        count('Einträge als „Ehemaliges Mitglied“')
        return { callsign: null, displayName: FORMER_MEMBER }
      case 'ignore':
        count('Einträge verworfen (Sperrliste)')
        return null
      default:
        push(issues.unknownNames, name, origin)
        return null
    }
  }

  // Bereiche: Code, Name oder Namensanfang („Missionsunterstützung“ → „Missionsunterstützung (Zeus)“)
  const areaByKey = new Map<string, string>()
  for (const a of master.areas) {
    areaByKey.set(slug(a.code), a.code)
    areaByKey.set(slug(a.name), a.code)
  }
  const areaCode = (name: string, origin: Origin): string | null => {
    const s = slug(name)
    if (!s) return null
    const hit = areaByKey.get(s) ?? master.areas.find(a => slug(a.name).startsWith(s))?.code
    if (!hit) push(issues.unknownAreas, name, origin)
    return hit ?? null
  }

  const roleAliases = new Map<string, string>()
  for (const [k, v] of Object.entries({ ...BUILTIN_ROLE_ALIASES, ...file.roles })) roleAliases.set(slug(k), v)
  const roleBySlug = new Map(master.roles.map(r => [r.slug, r]))
  const role = (name: string, origin: Origin) => {
    const s = slug(roleAliases.get(slug(name)) ?? name)
    const hit = roleBySlug.get(s)
    if (!hit) push(issues.unknownRoles, name, origin)
    return hit ?? null
  }

  /* Mitglieder */
  const careerNames = new Set(master.careers.map(c => c.name))
  const orgByMember = new Map<string, string>()
  for (const oe of master.orgUnits) for (const n of oe.members) orgByMember.set(nameKey(n), oe.name)

  const members: PlannedMember[] = activeRows.map((m) => {
    const careerName = master.careerByAffiliation[m.affiliation] ?? m.affiliation
    const career = careerNames.has(careerName) ? careerName : null
    if (!career && m.affiliation) issues.unknownCareers.push(`${m.name}: „${m.affiliation}“ (${m.origin})`)
    let rank: PlannedMember['rank'] = null
    if (m.rank) {
      const tracks = master.rankTracks.filter(t => t.career === career).map(t => t.code)
      const inCareer = master.ranks.filter(r => r.name === m.rank && tracks.includes(r.track))
      const anywhere = master.ranks.filter(r => r.name === m.rank)
      const hit = inCareer[0] ?? (anywhere.length === 1 ? anywhere[0] : undefined) ?? anywhere[0]
      if (hit) rank = { track: hit.track, name: hit.name }
      else issues.unknownRanks.push(`${m.name}: „${m.rank}“ (${m.origin})`)
      if (!inCareer.length && anywhere.length > 1) issues.warnings.push(`${m.name}: Rang „${m.rank}“ gehört zu keiner Rangtabelle der Laufbahn, genommen: ${hit?.track}`)
    }
    if (m.lastPromotionRaw) issues.warnings.push(`${m.name}: letzte Beförderung „${m.lastPromotionRaw}“ ist kein vollständiges Datum, bleibt leer (${m.origin})`)
    return {
      callsign: m.name,
      career,
      rank,
      orgUnit: orgByMember.get(nameKey(m.name)) ?? null,
      joinedOn: null,
      lastActiveOn: m.lastActiveOn,
      lastPromotionOn: m.lastPromotionOn,
      remark: m.remark,
    }
  })
  const noOrg = members.filter(m => !m.orgUnit).map(m => m.callsign)
  if (noOrg.length) issues.warnings.push(`Ohne OE laut Demo: ${noOrg.join(', ')}`)

  /* Altstunden */
  const legacyHours = list.legacyHours.flatMap((h) => {
    const p = person(h.name, h.origin)
    const area = areaCode(h.area, h.origin)
    if (!p?.callsign || !area) return []
    return [{ callsign: p.callsign, area, hours: h.hours }]
  })

  /* Einsätze */
  let sheetAreaDiffs = 0
  const uncredited: string[] = []
  const operations: PlannedOperation[] = list.operations.map((op, i) => {
    const zeus = op.zeus.flatMap(z => person(z, op.origins[0]!) ?? [])
    const participations = op.participations.flatMap((p) => {
      const who = person(p.name, p.origin)
      if (!who) return []
      const r = role(p.role, p.origin)
      // Die Sheets rechnen mit ihrem eigenen Bereich (Slotbezeichnung) – der gilt auch hier,
      // sonst stimmen die Stundenkonten nicht mit der Mitgliederliste überein (AA-31).
      const sheetCode = p.sheetArea ? areaCode(p.sheetArea, p.origin) : null
      const area = sheetCode ?? r?.area ?? null
      if (!area) {
        push(issues.unknownAreas, `Rolle „${p.role}“ ohne Bereich`, p.origin)
        return []
      }
      if (r && sheetCode && sheetCode !== r.area) sheetAreaDiffs++
      if (p.uncredited) {
        uncredited.push(`${p.uncredited.origin} ${op.date} „${op.title}“: ${who.callsign ?? who.displayName}${p.uncredited.comment ? ` – ${p.uncredited.comment}` : ''}`)
        return [{ ...who, roleSlug: r?.slug ?? null, roleName: r?.name ?? p.role, area, creditHours: 0 }]
      }
      return [{ ...who, roleSlug: r?.slug ?? null, roleName: r?.name ?? p.role, area }]
    })
    // Ein Mitglied darf pro Einsatz nur einmal teilnehmen
    const seen = new Set<string>()
    const unique = participations.filter((p) => {
      if (!p.callsign) return true
      if (seen.has(p.callsign)) {
        issues.warnings.push(`${op.date} „${op.title}“: ${p.callsign} doppelt, zweiter Eintrag verworfen`)
        return false
      }
      seen.add(p.callsign)
      return true
    })
    if (op.durationHours == null) issues.warnings.push(`${op.date} „${op.title}“: keine Dauer (${op.origins[0]})`)
    return {
      eventNo: i + 1,
      title: op.title,
      date: op.date,
      type: op.type,
      mapName: op.mapName,
      durationHours: op.durationHours,
      creditHours: op.durationHours ?? 0,
      zeus,
      participations: unique,
    }
  })
  if (uncredited.length) notes.push(`OPs 24: ${uncredited.length} Teilnahmen ohne Bereichszelle – wie in den Sheets ohne Stunden übernommen (z. B. Abzug als Strafe):\n${uncredited.map(x => `  - ${x}`).join('\n')}`)
  if (sheetAreaDiffs) notes.push(`OPs 24: Bei ${sheetAreaDiffs} Teilnahmen weicht der Bereich der Sheets vom Rollenkatalog der Demo ab; importiert wird der Bereich laut Sheets (wie die Stundenrechnung der Mitgliederliste).`)

  /* Ausbildungen */
  const trainings: PlannedTraining[] = list.trainings.flatMap((t) => {
    const area = areaCode(t.area, t.origin)
    if (!area) return []
    const trainers = t.trainers.flatMap(n => person(n, t.origin) ?? [])
    const trainer = trainers.find(x => x.callsign) ?? trainers[0] ?? null
    const participants: string[] = []
    for (const p of t.participants) {
      const who = person(p.name, p.origin)
      if (who?.callsign) participants.push(who.callsign)
      else if (who) count('Ausbildungs-Teilnahmen Ehemaliger (ohne Gutschrift verworfen)')
    }
    /* Manöver-Zeilen sind keine besuchte Ausbildung, sondern Ausbildungszeit aus dem Manöver (Einsatz gleichen Titels) */
    const sameTitle = operations.filter(o => slug(o.title) === slug(t.title))
    const op = sameTitle.length === 1 && sameTitle[0]!.type !== 'training' ? sameTitle[0]! : null
    const kind = op || eventTypeFromTitle(t.title) === 'drill' ? 'extra' as const : 'training' as const
    return [{ title: t.title, kind, eventNo: op?.eventNo ?? null, date: op?.date ?? null, area, hours: t.hours, trainer, extraTrainers: Math.max(0, trainers.length - 1), participants }]
  })
  const drillTime = trainings.filter(t => t.kind === 'extra')
  if (drillTime.length) {
    count('Manöver-Ausbildungszeit (Buchungen)', drillTime.length)
    const loose = [...new Set(drillTime.filter(t => t.eventNo == null).map(t => t.title))]
    if (loose.length) notes.push(`Ausbildungen 24: Manöver ohne passenden Einsatz in „OPs 24“ (Ausbildungszeit ohne Einsatzbezug übernommen): ${loose.map(x => `„${x}“`).join(', ')}`)
  }
  const extra = trainings.reduce((s, t) => s + t.extraTrainers, 0)
  if (extra) notes.push(`Ausbildungen 24: ${extra} weitere Ausbilder nicht gespeichert (das Schema kennt einen Ausbilder je Ausbildung).`)

  /* Slotfreigaben */
  const unlockRows = list.unlocks.flatMap((u) => {
    const who = person(u.name, u.origin)
    const r = role(u.role, u.origin)
    if (!who?.callsign || !r) return []
    return [{ callsign: who.callsign, roleSlug: r.slug, level: u.level, source: u.source, derived: u.derived }]
  })
  count('Freigaben NE (als verboten importiert)', unlockRows.filter(u => u.source === 'NE').length)
  count('Freigaben aus Formeln als feste Werte (Formel passt nicht ins Regelmuster)', unlockRows.filter(u => u.derived).length)
  const unlocks = unlockRows.map(({ derived: _, ...u }) => u)

  /* Bedingte Freigaben aus den Spaltenformeln; gleiche Bedingung und Stufe → eine Regel mit mehreren Folge-Rollen */
  const unlockRules: PlannedUnlockRule[] = []
  for (const r of list.unlockRules) {
    const from = role(r.ifRole, r.origin)
    const to = role(r.thenRole, r.origin)
    if (!from || !to) continue
    const ifLevels = formatLevels(r.ifLevels)
    const same = unlockRules.find(x => x.ifRoleSlug === from.slug && x.ifLevels === ifLevels && x.thenLevel === r.thenLevel)
    if (same) {
      if (!same.thenRoleSlugs.includes(to.slug)) same.thenRoleSlugs.push(to.slug)
    }
    else {
      unlockRules.push({ ifRoleSlug: from.slug, ifLevels, thenLevel: r.thenLevel, thenRoleSlugs: [to.slug] })
    }
  }
  count('Bedingte Freigaben (Regeln aus der Rollen-Matrix)', unlockRules.length)

  /* Abgleich: Ergeben die Regeln je Mitglied genau das, was die Formelzellen im Sheet anzeigen? */
  const slugIds = new Map<string, number>()
  const idOf = (sl: string) => slugIds.get(sl) ?? slugIds.set(sl, slugIds.size + 1).get(sl)!
  const rules = unlockRules.map((r, i) => ({ id: i + 1, ifRoleId: idOf(r.ifRoleSlug), ifLevels: parseLevels(r.ifLevels), thenLevel: r.thenLevel, thenRoleIds: r.thenRoleSlugs.map(idOf) }))
  const ownOf = new Map<string, Map<number, UnlockCode>>()
  for (const u of unlocks) {
    const own = ownOf.get(u.callsign) ?? new Map<number, UnlockCode>()
    own.set(idOf(u.roleSlug), u.level)
    ownOf.set(u.callsign, own)
  }
  const deviations: string[] = []
  let checked = 0
  for (const c of list.unlockChecks) {
    // Ohne Zählung und Hinweise: dieselben Namen und Rollen sind oben schon aufgelöst worden
    const who = resolver.resolve(c.name)
    const r = roleBySlug.get(slug(roleAliases.get(slug(c.role)) ?? c.role))?.slug
    if (who.kind !== 'member' || !r) continue
    checked++
    const got = deriveUnlock({ own: ownOf.get(who.callsign) ?? new Map(), baseRoleIds: new Set(), rules }, idOf(r)).code
    const want = c.expected ?? '-'
    if (got !== want) deviations.push(`${c.origin}: Sheet „${want}“, Regeln „${got}“`)
  }
  count('Regel-Abgleich: geprüfte Formelzellen', checked)
  if (deviations.length) {
    issues.warnings.push(`Regel-Abgleich: ${deviations.length} Formelzellen weichen von den Regeln ab:\n${deviations.slice(0, 30).map(d => `  - ${d}`).join('\n')}`)
  }

  /* Protokoll der Freigaben */
  const unlockLog = list.unlockLog.flatMap((l) => {
    const who = person(l.name, l.origin)
    if (!who?.callsign) return []
    const r = l.role ? role(l.role, l.origin) : null
    return [{
      callsign: who.callsign,
      at: l.date,
      data: { source: 'Rollen CL', how: l.how, what: l.what, area: l.area ? areaCode(l.area, l.origin) : null, role: r?.slug ?? (l.role || null), discord: l.discord },
    }]
  })

  /* Alias-Tabelle für die Datenbank: nur Schreibweisen aktiver Mitglieder und verworfene Einträge, keine Ehemaligen */
  const aliases = [
    ...Object.entries(file.aliases ?? {}).flatMap(([alias, target]) => {
      const m = resolver.resolve(target)
      return m.kind === 'member' ? [{ alias, callsign: m.callsign, note: 'aliases.json' }] : []
    }),
    ...(file.ignore ?? []).map(alias => ({ alias, callsign: null, note: 'verworfen (Sperrliste)' })),
  ]

  /* Personalakten, Wochenblätter, Missionsanmeldung */
  const roleSlugOf = (name: string) => roleBySlug.get(slug(roleAliases.get(slug(name)) ?? name))?.slug ?? null
  const ctx: HistoryContext = {
    master,
    callsigns: members.map(m => m.callsign),
    lookup: (name) => {
      const m = resolver.resolve(name)
      return m.kind === 'member' ? { kind: 'member', callsign: m.callsign } : { kind: m.kind }
    },
    strict: (name, origin) => {
      const m = resolver.resolve(name)
      if (m.kind === 'unknown') push(issues.unknownNames, name, origin)
      return m.kind === 'member' ? { kind: 'member', callsign: m.callsign } : { kind: m.kind }
    },
    roleSlug: roleSlugOf,
    memberRank: new Map(activeRows.map(m => [m.name, { rank: m.rank || null, career: members.find(x => x.callsign === m.name)?.career ?? null, lastPromotionOn: m.lastPromotionOn }])),
    count,
    warn: t => issues.warnings.push(t),
    note: t => notes.push(t),
  }
  const files = sources.personnelFiles ? planPersonnelFiles(ctx, sources.personnelFiles) : { records: [], facts: [] }
  // Eintritt und letzte Beförderung aus der Akte; bei der Beförderung gilt das spätere Datum von Akte und Mitgliederliste
  for (const f of files.facts) {
    const m = members.find(x => x.callsign === f.callsign)
    if (!m) continue
    m.joinedOn = f.joinedOn
    if (f.lastPromotionOn && (!m.lastPromotionOn || f.lastPromotionOn > m.lastPromotionOn)) m.lastPromotionOn = f.lastPromotionOn
  }
  const opRefs = operations.map(o => ({ eventNo: o.eventNo, date: o.date, title: o.title, participants: new Set(o.participations.flatMap(p => (p.callsign ? [p.callsign] : []))) }))
  const weekPlan = sources.weeklySheets ? planWeeks(ctx, sources.weeklySheets, opRefs) : { weeks: [], unknownNames: new Map<string, Origin[]>(), markStats: new Map() }
  // Abgebrochene Einsätze bekommen den Titel ihres Wochenblatts („Operation X (abgebrochen)“)
  for (const w of weekPlan.weeks) {
    const op = operations.find(o => o.eventNo === w.eventNo)
    if (op && isCancelledTitle(op.title) && w.title.trim()) op.title = `${w.title.trim()} (abgebrochen)`.slice(0, 200)
  }
  const signupChecks = sources.signupWorkbook ? checkSignupWorkbook(ctx, sources.signupWorkbook, master.orgUnits) : []
  const planned = sources.signupWorkbook
    ? planPlannedMissions(ctx, sources.signupWorkbook, sources.today ?? berlinDate(new Date()) as Day)
    : { missions: [], newRoles: [], guests: new Map<string, Origin[]>(), skipped: [] }

  const areaTransfers = sheetTransfers(master, list.transferFactors, notes)

  return {
    master: { ...master, areaTransfers },
    members,
    legacyHours,
    operations,
    trainings,
    unlocks,
    unlockRules,
    unlockLog,
    aliases,
    records: files.records,
    fileFacts: files.facts,
    weeks: weekPlan.weeks,
    weekUnknownNames: weekPlan.unknownNames,
    markStats: weekPlan.markStats,
    signupChecks,
    planned,
    sources: { personnelFiles: !!sources.personnelFiles, weeklySheets: !!sources.weeklySheets, signupWorkbook: !!sources.signupWorkbook },
    notes,
    counts,
    issues,
  }
}
