import { literalAfter } from '../js-literal.ts'
import { slug } from '../parse.ts'
import type { MasterData, StagedOrgUnit, StagedRank, StagedRole } from '../staging.ts'

/**
 * Stammdaten aus der Demo (HTML-Datei): Bereiche, Laufbahnen, Ranggruppen, Rangtabellen, Rollenkatalog, OEs.
 * Die Demo wird nicht ausgeführt; gelesen werden nur die Literale, in denen sie ihre Daten ablegt.
 * Bei Regeln und Stammdaten gilt: Demo vor Sheets.
 */

type Obj = Record<string, unknown>

const asArray = (v: unknown, what: string): unknown[] => {
  if (!Array.isArray(v)) throw new Error(`Demo: ${what} ist keine Liste`)
  return v
}
const asObj = (v: unknown, what: string): Obj => {
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error(`Demo: ${what} ist kein Objekt`)
  return v as Obj
}
const str = (v: unknown) => (typeof v === 'string' ? v : '')
const num = (v: unknown) => (typeof v === 'number' ? v : 0)
const numOrNull = (v: unknown) => (typeof v === 'number' ? v : null)

/** Laufbahnen ohne Manöver-Pflicht */
const EXEMPT_CAREERS = new Set(['Anwärter', 'Reservist'])

export function readDemo(html: string): MasterData {
  const areaCodes = asArray(literalAfter(html, /\bareas: (?=\[')/), 'areas').map(String)
  const areaNames = asArray(literalAfter(html, 'areaNames: '), 'areaNames').map(String)
  const areaDist = asArray(literalAfter(html, 'areaDist: '), 'areaDist')
  const areaColors = asArray(literalAfter(html, /\barea: (?=\['#)/), 'COL.area').map(String)
  if (areaNames.length !== areaCodes.length) throw new Error('Demo: areas und areaNames sind unterschiedlich lang')

  const areas = areaCodes.map((code, i) => ({ code, name: areaNames[i]!, color: areaColors[i] ?? '#9AA3B2', sort: i }))
  const areaTransfers = areaDist.flatMap((list, i) => asArray(list, `areaDist[${i}]`).map((t) => {
    const o = asObj(t, 'areaDist-Eintrag')
    return { from: areaCodes[i]!, to: areaCodes[num(o.to)]!, factor: num(o.f) }
  }))

  const careerNames = asArray(literalAfter(html, 'laufbahnen: '), 'laufbahnen').map(String)
  const careers = careerNames.map((name, i) => ({ name, exemptFromDrills: EXEMPT_CAREERS.has(name), sort: i }))

  const rankGroups = asArray(literalAfter(html, 'var rankGroups = '), 'rankGroups').map((g, i) => {
    const o = asObj(g, 'rankGroup')
    return { key: str(o.k), name: str(o.name), color: str(o.col), sort: i }
  })

  const RT = asObj(literalAfter(html, 'var RT = '), 'RT')
  const rankTracks = Object.entries(RT).map(([code, t], i) => {
    const o = asObj(t, `RT.${code}`)
    return { code, name: str(o.name), career: str(o.lb), sort: i }
  })
  const ranks: StagedRank[] = Object.entries(RT).flatMap(([code, t]) =>
    asArray(asObj(t, `RT.${code}`).rows, `RT.${code}.rows`).map((r, i) => {
      const o = asObj(r, 'Rang')
      return {
        track: code,
        group: str(o.grp),
        name: str(o.rank),
        abbr: str(o.abbr),
        kiHours: num(o.ki),
        kiTotalHours: num(o.kiT),
        leadHours: num(o.fhr),
        platoonLeadHours: num(o.zgf),
        missionSupportHours: num(o.ms),
        minTimeFactor: numOrNull(o.f),
        fixedMinDays: numOrNull(o.fixMin),
        fixedRegularDays: numOrNull(o.fixReg),
        appointment: o.nom === true,
        func: str(o.func),
        note: str(o.note),
        extraRequirement: str(o.extra),
        sort: i,
      }
    }))

  // Rollenkatalog: Reihenfolge der Slotfreigaben-Matrix (UL), dazu die Slotbezeichnungen (stdA).
  // Der Bereich einer Rolle ist der der Stunden-Gutschrift (stdA); UL.area gruppiert nur die Matrix-Spalten.
  const UL = asObj(literalAfter(html, 'var UL = '), 'UL')
  const ulRoles = asArray(UL.roles, 'UL.roles').map(String)
  const ulArea = asArray(UL.area, 'UL.area').map(String)
  const roleHint = asObj(literalAfter(html, 'var roleHint = '), 'roleHint')
  const creditArea = new Map<string, string>()
  const stdRoles: string[] = []
  const stdA = /\(('(?:[^'\\]|\\.)*'(?:\s*\+\s*'(?:[^'\\]|\\.)*')*)\)\.split\(';'\)\.forEach\(function \(x\) \{ var f = x\.split\(':'\); stdA/.exec(html)
  if (!stdA) throw new Error('Demo: Slotbezeichnungen (stdA) nicht gefunden')
  for (const part of String(literalAfter(stdA[1]!, '')).split(';')) {
    const [name, idx] = part.split(':')
    const area = areaCodes[Number(idx)]
    if (!name || !area) continue
    creditArea.set(slug(name), area)
    stdRoles.push(name)
  }
  const roles: StagedRole[] = []
  const seen = new Set<string>()
  const addRole = (name: string, fallbackArea: string) => {
    const s = slug(name)
    const area = creditArea.get(s) ?? fallbackArea
    if (!s || seen.has(s) || !areaCodes.includes(area)) return
    seen.add(s)
    roles.push({ name, slug: s, area, hint: str(roleHint[name]), sort: roles.length })
  }
  ulRoles.forEach((name, i) => addRole(name, ulArea[i] ?? ''))
  stdRoles.forEach(name => addRole(name, ''))

  const LB = asObj(literalAfter(html, 'var LB = '), 'LB')
  const careerByAffiliation: Record<string, string> = {}
  for (const [k, v] of Object.entries(LB)) careerByAffiliation[k] = str(v)

  const oeColors = asObj(literalAfter(html, /\boe: (?=\{ ')/), 'COL.oe')
  const orgUnits: StagedOrgUnit[] = asArray(literalAfter(html, 'var oes = '), 'oes').map((x, i) => {
    const o = asObj(x, 'OE')
    const name = str(o.name)
    const kind = name === 'Reserve' ? 'reserve' : name === 'Ohne Zuordnung' ? 'unassigned' : 'oe'
    const color = str(oeColors[name]) || null
    return { name, kind, color, sort: i, members: asArray(o.list ?? [], 'OE-Liste').map(String) }
  })

  return { areas, areaTransfers, careers, rankGroups, rankTracks, ranks, roles, orgUnits, careerByAffiliation }
}
