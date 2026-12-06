/**
 * 05.1 Modset: Preset für den Arma-3-Launcher zusammenstellen, Launcher-Presets einlesen, Version nach SemVer erhöhen.
 * Regeln aus der Demo (Panel.dc.html, Abschnitt „20. Modset“ und `buildPreset`/`presetHtml`/`parsePreset`/`semverPlan`).
 */

export interface ModRef {
  name: string
  workshopId: string
}

/** Kern-Mod; `featured` = auf der Landingpage vorgestellt (Beschreibung aus dem Steam Workshop) */
export interface CoreMod extends ModRef {
  featured?: boolean
}

/** Creator DLC: gekauft → DLC-Liste am Ende, nicht gekauft → Kompatibilitätsdaten ganz oben */
export interface ModsetDlc {
  name: string
  appId: string
  /** Workshop-ID der Kompatibilitätsdaten für Nicht-Besitzer; leer = keine */
  compatId: string
  /** Name der Kompatibilitätsdaten im Workshop; leer = „<Name> - Compatibility Data“ */
  compatName: string
}

export interface ModsetOption {
  name: string
  /** Leer = für Spieler gesperrt („Workshop-ID fehlt“) */
  workshopId: string
  description: string
  /** Warnung, die Spieler immer sehen (z. B. „nur für den Missionsbau, nicht auf dem Server“); leer = keine */
  warning: string
  /** Standardmäßig aktiv: Spieler müssen die Mod selbst abwählen */
  defaultOn: boolean
  /** Auf der Landingpage vorgestellt */
  featured?: boolean
  /** Abhängigkeiten und Compats, die automatisch mitkommen */
  deps: ModRef[]
}

export interface ModsetGroup {
  name: string
  /** Genau eine Auswahl (Radios mit „Ohne“) statt mehrerer */
  exactlyOne: boolean
  options: ModsetOption[]
}

export interface ModsetContent {
  version: string
  coreName: string
  additionalName: string
  /** Reihenfolge = Ladereihenfolge */
  core: CoreMod[]
  dlcs: ModsetDlc[]
  groups: ModsetGroup[]
}

/**
 * Auswahl eines Mitglieds: gekaufte DLCs (Steam-App-ID), ausdrücklich gewählte optionale Mods (Workshop-ID) und
 * abgewählte Standard-Mods. Standard-Mods sind aktiv, solange sie nicht in `off` stehen; so wirkt ein später
 * gesetzter Standard auch bei Mitgliedern, die schon eine Auswahl gespeichert haben.
 */
export interface ModsetSelection {
  ownedDlcs: readonly string[]
  options: readonly string[]
  off?: readonly string[]
}

export interface PresetMod extends ModRef {
  /** Kompatibilitätsdaten statt des DLCs (Name des DLCs) */
  compatFor?: string
  /** Abhängigkeit einer optionalen Mod (Name der Mod) */
  dependencyOf?: string
}

export interface Preset {
  name: string
  fileName: string
  mods: PresetMod[]
  /** Gekaufte Creator DLCs, stehen in der DLC-Liste nach den Mods */
  dlcs: { name: string, appId: string }[]
  /** Gewählte optionale Mods (ohne Abhängigkeiten) */
  optional: number
  dependencies: number
  compat: number
  html: string
}

export const WORKSHOP_URL = 'https://steamcommunity.com/sharedfiles/filedetails/?id='
export const STORE_URL = 'https://store.steampowered.com/app/'

/** Standardname der Kompatibilitätsdaten, wenn ein DLC neu angelegt oder umbenannt wird */
export function compatNameFor(dlcName: string): string {
  return `Arma 3 Creator DLC: ${dlcName} - Compatibility Data for Non-Owners`
}

/**
 * Aktive Optionen einer Gruppe: ausdrücklich gewählte und nicht abgewählte Standard-Mods. Bei „genau eine“ gewinnt
 * eine ausdrücklich gewählte vor dem Standard, sonst die erste in der Reihenfolge der Gruppe.
 */
function pickedOptions(group: ModsetGroup, chosen: ReadonlySet<string>, off: ReadonlySet<string>): ModsetOption[] {
  const avail = group.options.filter(o => o.workshopId)
  const isDefault = (o: ModsetOption) => o.defaultOn && !off.has(o.workshopId)
  if (group.exactlyOne) {
    const explicit = avail.filter(o => chosen.has(o.workshopId))
    return (explicit.length ? explicit : avail.filter(isDefault)).slice(0, 1)
  }
  return avail.filter(o => chosen.has(o.workshopId) || isDefault(o))
}

/**
 * Bereinigt eine Auswahl: unbekannte IDs fallen weg, Standard-Mods werden eingerechnet, bei „genau eine“ bleibt
 * höchstens eine je Gruppe. `options` ist danach die tatsächlich aktive Liste.
 */
export function normalizeSelection(m: ModsetContent, sel: ModsetSelection): ModsetSelection {
  const chosen = new Set(sel.options)
  const off = new Set(sel.off ?? [])
  const known = new Set(m.groups.flatMap(g => g.options.map(o => o.workshopId)).filter(Boolean))
  return {
    ownedDlcs: m.dlcs.filter(d => sel.ownedDlcs.includes(d.appId)).map(d => d.appId),
    options: m.groups.flatMap(g => pickedOptions(g, chosen, off).map(o => o.workshopId)),
    off: [...off].filter(id => known.has(id)),
  }
}

const without = (xs: readonly string[], drop: ReadonlySet<string>) => xs.filter(x => !drop.has(x))

/**
 * Optionale Mod an- oder abwählen. Eine abgewählte Standard-Mod wird in `off` gemerkt; bei „genau eine“ ersetzt die
 * Wahl alle anderen der Gruppe (auch den Standard). Arbeitet auf der gespeicherten, nicht der bereinigten Auswahl.
 */
export function toggleModsetOption(m: ModsetContent, sel: ModsetSelection, groupIndex: number, workshopId: string): ModsetSelection {
  const g = m.groups[groupIndex]
  const o = g?.options.find(x => x.workshopId === workshopId)
  if (!g || !o || !workshopId) return sel
  const off = sel.off ?? []
  const only = new Set([workshopId])
  if (g.exactlyOne) {
    const inGroup = new Set(g.options.map(x => x.workshopId))
    const otherDefaults = g.options.filter(x => x.defaultOn && x.workshopId && x.workshopId !== workshopId).map(x => x.workshopId)
    return { ...sel, options: [...without(sel.options, inGroup), workshopId], off: [...new Set([...without(off, only), ...otherDefaults])] }
  }
  const on = normalizeSelection(m, sel).options.includes(workshopId)
  if (on) return { ...sel, options: without(sel.options, only), off: o.defaultOn ? [...without(off, only), workshopId] : without(off, only) }
  return { ...sel, options: [...without(sel.options, only), workshopId], off: without(off, only) }
}

/** „Ohne“ in einer Gruppe mit genau einer Auswahl: nichts gewählt, Standard abgewählt */
export function clearModsetGroup(m: ModsetContent, sel: ModsetSelection, groupIndex: number): ModsetSelection {
  const g = m.groups[groupIndex]
  if (!g) return sel
  const inGroup = new Set(g.options.map(x => x.workshopId))
  const defaults = g.options.filter(x => x.defaultOn && x.workshopId).map(x => x.workshopId)
  return { ...sel, options: without(sel.options, inGroup), off: [...new Set([...(sel.off ?? []), ...defaults])] }
}

/** Gewählte Mods mit Warnung (für den Hinweis am Preset) */
export function selectedWarnings(m: ModsetContent, sel: ModsetSelection): { name: string, warning: string }[] {
  const on = new Set(normalizeSelection(m, sel).options)
  return m.groups.flatMap(g => g.options).filter(o => o.warning && on.has(o.workshopId)).map(o => ({ name: o.name, warning: o.warning }))
}

/** Ältere gespeicherte Stände (Archiv) ohne neuere Felder lesbar machen */
export function normalizeModsetContent(raw: Partial<Omit<ModsetContent, 'groups'>> & { groups?: { name?: string, exactlyOne?: boolean, options?: Partial<ModsetOption>[] }[] }): ModsetContent {
  const str = (x: unknown) => (typeof x === 'string' ? x : '')
  const refs = (xs: unknown) => (Array.isArray(xs) ? xs : []).map((x: Partial<ModRef>) => ({ name: str(x?.name), workshopId: str(x?.workshopId) }))
  return {
    version: str(raw.version),
    coreName: str(raw.coreName),
    additionalName: str(raw.additionalName),
    core: (Array.isArray(raw.core) ? raw.core : []).map((x: Partial<CoreMod>) => ({ name: str(x?.name), workshopId: str(x?.workshopId), featured: !!x?.featured })),
    dlcs: (Array.isArray(raw.dlcs) ? raw.dlcs : []).map(d => ({ name: str(d?.name), appId: str(d?.appId), compatId: str(d?.compatId), compatName: str(d?.compatName) })),
    groups: (Array.isArray(raw.groups) ? raw.groups : []).map(g => ({
      name: str(g?.name),
      exactlyOne: !!g?.exactlyOne,
      options: (Array.isArray(g?.options) ? g.options : []).map(o => ({
        name: str(o?.name),
        workshopId: str(o?.workshopId),
        description: str(o?.description),
        warning: str(o?.warning),
        defaultOn: !!o?.defaultOn,
        featured: !!o?.featured,
        deps: refs(o?.deps),
      })),
    })),
  }
}

/**
 * Preset bauen. Ladereihenfolge: 1. Kompatibilitätsdaten nicht gekaufter C-DLCs, 2. Kern-Mods in gespeicherter
 * Reihenfolge, 3. gewählte optionale Mods mit ihren Abhängigkeiten. Gekaufte C-DLCs kommen in die DLC-Liste.
 * Doppelte Workshop-IDs stehen nur einmal drin (die erste gewinnt). Mit optionalen Mods heißt das Preset „Additional“.
 */
export function buildPreset(m: ModsetContent, sel: ModsetSelection): Preset {
  const owned = new Set(sel.ownedDlcs)
  const chosen = new Set(sel.options)
  const off = new Set(sel.off ?? [])
  const raw: PresetMod[] = []
  const dlcs: Preset['dlcs'] = []
  let compat = 0
  for (const d of m.dlcs) {
    if (owned.has(d.appId)) dlcs.push({ name: d.name, appId: d.appId })
    else if (d.compatId) {
      raw.push({ name: d.compatName || `${d.name} - Compatibility Data`, workshopId: d.compatId, compatFor: d.name })
      compat++
    }
  }
  for (const c of m.core) raw.push({ name: c.name, workshopId: c.workshopId })
  let optional = 0
  for (const g of m.groups) {
    for (const o of pickedOptions(g, chosen, off)) {
      raw.push({ name: o.name, workshopId: o.workshopId })
      optional++
      for (const x of o.deps) if (x.workshopId) raw.push({ name: x.name, workshopId: x.workshopId, dependencyOf: o.name })
    }
  }
  const seen = new Set<string>()
  const mods = raw.filter((x) => {
    if (seen.has(x.workshopId)) return false
    seen.add(x.workshopId)
    return true
  })
  const name = `${optional ? m.additionalName : m.coreName} ${m.version}`
  return {
    name,
    fileName: `Arma 3 Preset ${name}.html`,
    mods,
    dlcs,
    optional,
    dependencies: mods.filter(x => x.dependencyOf).length,
    compat,
    html: presetHtml(name, mods, dlcs),
  }
}

function esc(x: string): string {
  return String(x).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

/** Für Attributwerte zusätzlich Anführungszeichen maskieren (Preset-Name im meta-Tag) */
function escAttr(x: string): string {
  return esc(x).replace(/"/g, '&quot;')
}

/* Stylesheet des Launcher-Exports, zeichengleich (Tabs, Leerzeilen und das Tab nach „background: #000;“ inklusive) */
const LAUNCHER_CSS = 'body {\n\tmargin: 0;\n\tpadding: 0;\n\tcolor: #fff;\n\tbackground: #000;\t\n}\n\nbody, th, td {\n\tfont: 95%/1.3 Roboto, Segoe UI, Tahoma, Arial, Helvetica, sans-serif;\n}\n\ntd {\n    padding: 3px 30px 3px 0;\n}\n\nh1 {\n    padding: 20px 20px 0 20px;\n    color: white;\n    font-weight: 200;\n    font-family: segoe ui;\n    font-size: 3em;\n    margin: 0;\n}\n\nem {\n    font-variant: italic;\n    color:silver;\n}\n\n.before-list {\n    padding: 5px 20px 10px 20px;\n}\n\n.mod-list {\n    background: #222222;\n    padding: 20px;\n}\n\n.dlc-list {\n    background: #222222;\n    padding: 20px;\n}\n\n.footer {\n    padding: 20px;\n    color:gray;\n}\n\n.whups {\n    color:gray;\n}\n\na {\n    color: #D18F21;\n    text-decoration: underline;\n}\n\na:hover {\n    color:#F1AF41;\n    text-decoration: none;\n}\n\n.from-steam {\n    color: #449EBD;\n}\n.from-local {\n    color: gray;\n}\n\n'

/** Preset-Datei Zeichen für Zeichen wie ein Export aus dem Arma-3-Launcher */
export function presetHtml(name: string, mods: readonly ModRef[], dlcs: readonly { name: string, appId: string }[]): string {
  let out = '<?xml version="1.0" encoding="utf-8"?>\n<html>\n  <!--Created by Arma 3 Launcher: https://arma3.com-->\n  <head>\n    <meta name="arma:Type" content="preset" />\n    <meta name="arma:PresetName" content="' + escAttr(name) + '" />\n    <meta name="generator" content="Arma 3 Launcher - https://arma3.com" />\n    <title>Arma 3</title>\n    <link href="https://fonts.googleapis.com/css?family=Roboto" rel="stylesheet" type="text/css" />\n    <style>\n' + LAUNCHER_CSS + '</style>\n  </head>\n  <body>\n    <h1>Arma 3  - Preset <strong>' + esc(name) + '</strong></h1>\n    <p class="before-list">\n      <em>To import this preset, drag this file onto the Launcher window. Or click the MODS tab, then PRESET in the top right, then IMPORT at the bottom, and finally select this file.</em>\n    </p>\n    <div class="mod-list">\n      <table>\n'
  for (const m of mods) {
    const u = 'http://steamcommunity.com/sharedfiles/filedetails/?id=' + m.workshopId
    out += '        <tr data-type="ModContainer">\n          <td data-type="DisplayName">' + esc(m.name) + '</td>\n          <td>\n            <span class="from-steam">Steam</span>\n          </td>\n          <td>\n            <a href="' + u + '" data-type="Link">' + u + '</a>\n          </td>\n        </tr>\n'
  }
  out += '      </table>\n    </div>\n    <div class="dlc-list">\n      <table>\n'
  for (const d of dlcs) {
    const u = 'http://store.steampowered.com/app/' + d.appId
    out += '        <tr data-type="DlcContainer">\n          <td data-type="DisplayName">' + esc(d.name) + '</td>\n          <td>\n            <a href="' + u + '" data-type="Link">' + u + '</a>\n          </td>\n        </tr>\n'
  }
  out += '      </table>\n    </div>\n    <div class="footer">\n      <span>Created by Arma 3 Launcher by Bohemia Interactive.</span>\n    </div>\n  </body>\n</html>'
  return out
}

/**
 * Mods aus einer exportierten Launcher-Datei lesen (Name und Workshop-ID, Reihenfolge der Datei).
 * Ohne Regex über den ganzen Text, damit eingefügter Text die Laufzeit nicht aufblähen kann (linear in der Länge).
 */
export function parsePreset(text: string): ModRef[] {
  const OPEN = '<td data-type="DisplayName">'
  const ID = 'filedetails/?id='
  const un = (x: string) => x.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, '\'').replace(/&amp;/g, '&').trim()
  const src = text || ''
  const out: ModRef[] = []
  let at = src.indexOf(OPEN)
  while (at >= 0) {
    const start = at + OPEN.length
    const next = src.indexOf(OPEN, start)
    const end = src.indexOf('</td>', start)
    const stop = next < 0 ? src.length : next
    if (end >= 0 && end < stop) {
      const idAt = src.indexOf(ID, end)
      if (idAt >= 0 && idAt < stop) {
        let i = idAt + ID.length
        let id = ''
        while (i < src.length && src.charCodeAt(i) >= 48 && src.charCodeAt(i) <= 57) id += src[i++]
        if (id) out.push({ name: un(src.slice(start, end)), workshopId: id })
      }
    }
    at = next
  }
  return out
}

/** Version im Preset-Namen der Datei („0 EuDef Core v2.1.0“ → „v2.1.0“) */
export function presetFileVersion(text: string): string | null {
  const MARK = 'arma:PresetName" content="'
  const src = text || ''
  const at = src.indexOf(MARK)
  if (at < 0) return null
  const start = at + MARK.length
  const end = src.indexOf('"', start)
  const content = src.slice(start, end < 0 ? src.length : end)
  return /v\d+(?:\.\d+)*/.exec(content)?.[0] ?? null
}

/**
 * Kern-Mods aus einem Launcher-Preset übernehmen: Kompatibilitätsdaten der DLCs und optionale Mods (samt Abhängigkeiten)
 * werden erkannt und ausgelassen, die Reihenfolge der Datei bleibt.
 */
export function coreFromPreset(m: Pick<ModsetContent, 'dlcs' | 'groups'> & { core?: CoreMod[] }, text: string): { core: CoreMod[], skipped: number, fileVersion: string | null } {
  const featured = new Set((m.core ?? []).filter(c => c.featured).map(c => c.workshopId))
  const rows = parsePreset(text).map(r => (featured.has(r.workshopId) ? { ...r, featured: true } : r))
  const skip = new Set<string>()
  for (const d of m.dlcs) if (d.compatId) skip.add(d.compatId)
  for (const g of m.groups) for (const o of g.options) if (o.workshopId) skip.add(o.workshopId)
  const core = rows.filter(r => !skip.has(r.workshopId))
  return { core, skipped: rows.length - core.length, fileVersion: presetFileVersion(text) }
}

export type SemverKind = 'major' | 'minor' | 'patch'

export interface SemverPlan {
  /** Leer = Kern unverändert */
  kind: SemverKind | ''
  next: string
  /** „1 entfernt, 2 neu, Reihenfolge geändert“ */
  why: string
  /** false: Kern geändert, aber die alte Version ist keine SemVer-Version → von Hand setzen */
  ok: boolean
}

export const SEMVER_LABEL: Record<SemverKind, string> = { major: 'Major', minor: 'Minor', patch: 'Hotfix' }

/**
 * Versionsplan: Mod entfernt → Major, Mod neu → Minor, nur umbenannt (gleiche ID) oder umsortiert → Hotfix.
 * Kern-Mods und DLC-Kompatibilität zählen, optionale Mods nicht.
 */
export function semverPlan(old: Pick<ModsetContent, 'version' | 'core' | 'dlcs'>, next: Pick<ModsetContent, 'core' | 'dlcs'>): SemverPlan {
  const seq = (x: Pick<ModsetContent, 'core' | 'dlcs'>) => [...x.dlcs.filter(d => d.compatId).map(d => d.compatId), ...x.core.filter(c => c.workshopId).map(c => c.workshopId)]
  const mods = (x: Pick<ModsetContent, 'core' | 'dlcs'>) => {
    const out = new Map<string, string>()
    for (const c of x.core) if (c.workshopId) out.set(c.workshopId, c.name)
    for (const d of x.dlcs) if (d.compatId) out.set(d.compatId, d.compatName || d.name)
    return out
  }
  const a = mods(old)
  const b = mods(next)
  let added = 0
  let removed = 0
  let renamed = 0
  for (const [id, n] of b) {
    if (!a.has(id)) added++
    else if (a.get(id) !== n) renamed++
  }
  for (const id of a.keys()) if (!b.has(id)) removed++
  const sa = seq(old).filter(id => b.has(id))
  const sb = seq(next).filter(id => a.has(id))
  const moved = sa.join(',') !== sb.join(',')
  const kind: SemverPlan['kind'] = removed ? 'major' : added ? 'minor' : renamed || moved ? 'patch' : ''
  const m = /^(v?)(\d+)\.(\d+)\.(\d+)$/.exec((old.version || '').trim())
  let version = old.version
  if (m && kind) {
    let [M, N, P] = [Number(m[2]), Number(m[3]), Number(m[4])]
    if (kind === 'major') [M, N, P] = [M + 1, 0, 0]
    else if (kind === 'minor') [N, P] = [N + 1, 0]
    else P++
    version = `${m[1]}${M}.${N}.${P}`
  }
  const why = [removed ? `${removed} entfernt` : '', added ? `${added} neu` : '', renamed ? `${renamed} umbenannt` : '', moved ? 'Reihenfolge geändert' : ''].filter(Boolean).join(', ')
  return { kind, next: version, why, ok: !!m || !kind }
}

/** Neue Version beim Speichern: von Hand gesetzt hat Vorrang, sonst nach SemVer; null = von Hand setzen nötig */
export function nextModsetVersion(old: Pick<ModsetContent, 'version' | 'core' | 'dlcs'>, next: Pick<ModsetContent, 'version' | 'core' | 'dlcs'>): { version: string, manual: boolean, plan: SemverPlan } | null {
  const plan = semverPlan(old, next)
  const manual = next.version.trim() !== old.version
  if (manual) return { version: next.version.trim(), manual, plan }
  if (plan.kind && !plan.ok) return null
  return { version: plan.next, manual, plan }
}

const DIGITS = /^\d+$/

/** Prüfung vor dem Speichern wie in der Demo: Name und Ziffern-ID überall nötig; Optionen ohne ID sind erlaubt (für Spieler gesperrt) */
export function modsetIssues(m: ModsetContent): string[] {
  const bad: string[] = []
  if (!m.version.trim()) bad.push('Version')
  if (!m.coreName.trim()) bad.push('Name ohne optionale Mods')
  if (!m.additionalName.trim()) bad.push('Name mit optionalen Mods')
  for (const c of m.core) if (!c.name.trim() || !DIGITS.test(c.workshopId)) bad.push(`Kern-Mod „${c.name || '?'}“`)
  for (const d of m.dlcs) if (!d.name.trim() || !DIGITS.test(d.appId) || (d.compatId && !DIGITS.test(d.compatId))) bad.push(`DLC „${d.name || '?'}“`)
  for (const g of m.groups) {
    if (!g.name.trim()) bad.push('Gruppe ohne Namen')
    for (const o of g.options) {
      if (!o.name.trim() || (o.workshopId && !DIGITS.test(o.workshopId))) bad.push(`Option „${o.name || '?'}“`)
      for (const x of o.deps) if (!x.name.trim() || !DIGITS.test(x.workshopId)) bad.push(`Abhängigkeit „${x.name || '?'}“ von ${o.name || '?'}`)
    }
  }
  return bad
}

/** Auf der Landingpage vorgestellte Mods (Kern und optional) in Modset-Reihenfolge, je Workshop-ID einmal */
export function featuredMods(m: Pick<ModsetContent, 'core' | 'groups'>): ModRef[] {
  const all = [...m.core.filter(c => c.featured), ...m.groups.flatMap(g => g.options.filter(o => o.featured))]
  const seen = new Set<string>()
  return all.filter(x => x.workshopId && !seen.has(x.workshopId) && seen.add(x.workshopId)).map(x => ({ name: x.name, workshopId: x.workshopId }))
}

/**
 * Workshop-Beschreibung (Steam-BBCode) als kurzer Fließtext für die Landingpage: Bilder, Videos, Code und Überschriften fallen weg,
 * Links behalten ihren Text, Absätze werden zu Leerzeichen; gekürzt am Wortende mit „…“.
 */
export function workshopSummary(bbcode: string, max = 280): string {
  let t = (bbcode || '').slice(0, 20000).replace(/\[(img|previewyoutube|code|noparse|h1|h2|h3)[^\]]*\][\s\S]*?\[\/\1\]/gi, ' ')
  t = t.replace(/\[url=[^\]]*\]([\s\S]*?)\[\/url\]/gi, '$1')
  t = t.replace(/\[\*\]/g, ' · ').replace(/\[\/?[a-z0-9]+(?:=[^\]]*)?\]/gi, ' ')
  t = t.replace(/https?:\/\/\S+/g, ' ').replace(/\s+/g, ' ').replace(/^[\s·]+/, '').trim()
  if (t.length <= max) return t
  const cut = t.slice(0, max + 1)
  const at = cut.lastIndexOf(' ')
  return `${(at > max * 0.6 ? cut.slice(0, at) : cut.slice(0, max)).replace(/[\s,;:.·–-]+$/, '')} …`
}
