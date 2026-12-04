/**
 * Organisation und Rechte aus dem Demo-Datenbestand (`Demo-Datenbestand.json` aus dem EUDEF-Paket, Stand 04.12.2026):
 * Dienstposten mit Voraussetzungen, Organigramm, Leiter-Posten der OEs, Dienstposten der Mitglieder, Rechtevergabe,
 * Superuser und die Aufnahme-Checkliste. Personenbezogen sind nur die Zuordnungen zu Callsigns; die Datei bleibt
 * deshalb wie alle Quellen in import-data/.
 */

type Obj = Record<string, unknown>

const obj = (v: unknown, what: string): Obj => {
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error(`Demo-Datenbestand: ${what} ist kein Objekt`)
  return v as Obj
}
const arr = (v: unknown, what: string): unknown[] => {
  if (!Array.isArray(v)) throw new Error(`Demo-Datenbestand: ${what} ist keine Liste`)
  return v
}
const str = (v: unknown) => (typeof v === 'string' ? v : '')
const strings = (v: unknown, what: string) => arr(v ?? [], what).map(String)

export interface DemoPost {
  name: string
  sort: number
  /** Mindestrang (Name) und Laufbahnen aus `dpMeta` */
  minRank: string | null
  careers: string[]
}

export interface DemoPostSlot { post: string, title: string, target: number }

export interface DemoDepartment {
  kind: 'command' | 'staff' | 'oe'
  code: string
  staffCode: string
  name: string
  echelon: string | null
  /** Führung bzw. Leitung der Abteilung */
  posts: DemoPostSlot[]
  sections: { name: string, posts: DemoPostSlot[] }[]
}

export interface DemoOrgData {
  posts: DemoPost[]
  departments: DemoDepartment[]
  /** OE → Leiter-Posten (null bei „Ohne Zuordnung“) */
  orgUnitLeads: { name: string, leadPost: string | null }[]
  grants: {
    careers: Record<string, string[]>
    posts: Record<string, string[]>
    members: Record<string, string[]>
  }
  superusers: string[]
  /** Callsign → Dienstposten */
  memberPosts: Record<string, string[]>
  /** Callsign → Laufbahn laut Demo, nur für den Rechte-Abgleich */
  memberCareers: Record<string, string>
  onboardingSteps: string[]
  /**
   * Bestätigter Urlaub (`leave`, Status „bestätigt“), z. B. Status „Urlaub“ aus der Mitgliederliste.
   * Offene Anträge der Demo sind Beispiele und werden nicht übernommen.
   */
  leaves: { name: string, fromOn: string | null, toOn: string | null, reason: string }[]
}

/** "08.12.2026" → "2026-12-08" */
function isoDay(v: unknown): string | null {
  const m = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(str(v))
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null
}

function slots(list: unknown, what: string): DemoPostSlot[] {
  return arr(list ?? [], what).map((p) => {
    const o = obj(p, what)
    return { post: str(o.dp), title: str(o.title), target: typeof o.soll === 'number' ? o.soll : 1 }
  })
}

export function readDemoData(json: string): DemoOrgData {
  const D = obj(JSON.parse(json), 'Datei')

  const dpMeta = obj(D.dpMeta ?? {}, 'dpMeta')
  const posts = strings(D.dienstposten, 'dienstposten').map((name, sort) => {
    const meta = dpMeta[name] ? obj(dpMeta[name], `dpMeta.${name}`) : {}
    return { name, sort, minRank: str(meta.minRank) || null, careers: strings(meta.lbs, `dpMeta.${name}.lbs`) }
  })

  const org = obj(D.org, 'org')
  const command = obj(org.command, 'org.command')
  const departments: DemoDepartment[] = [{
    kind: 'command',
    code: 'KDT',
    staffCode: '',
    name: str(command.name),
    echelon: str(command.echelon) || null,
    posts: slots(command.posts, 'org.command.posts'),
    sections: [],
  }]
  for (const [i, s] of arr(org.staff, 'org.staff').entries()) {
    const o = obj(s, `org.staff[${i}]`)
    const isOe = o.oes === true
    departments.push({
      kind: isOe ? 'oe' : 'staff',
      code: str(o.code),
      staffCode: str(o.s),
      name: str(o.name),
      echelon: null,
      posts: slots(o.lead, `org.staff[${i}].lead`),
      // Die Einheiten der OE-Abteilung bildet das Portal aus den OEs selbst
      sections: isOe
        ? []
        : arr(o.units ?? [], `org.staff[${i}].units`).map((u, j) => {
            const uo = obj(u, `org.staff[${i}].units[${j}]`)
            return { name: str(uo.name), posts: slots(uo.posts, `org.staff[${i}].units[${j}].posts`) }
          }),
    })
  }

  const orgUnitLeads = arr(D.oes, 'oes').map((x, i) => {
    const o = obj(x, `oes[${i}]`)
    return { name: str(o.name), leadPost: str(o.post) || null }
  })

  const G = obj(D.grants, 'grants')
  const map = (v: unknown, what: string) => Object.fromEntries(Object.entries(obj(v ?? {}, what)).map(([k, list]) => [k, strings(list, `${what}.${k}`)]))

  const members = obj(D.members, 'members')
  const memberPosts: Record<string, string[]> = {}
  const memberCareers: Record<string, string> = {}
  for (const [name, rec] of Object.entries(members)) {
    const o = obj(rec, `members.${name}`)
    memberPosts[name] = strings(o.dp, `members.${name}.dp`)
    memberCareers[name] = str(o.func)
  }

  return {
    posts,
    departments,
    orgUnitLeads,
    grants: { careers: map(G.lb, 'grants.lb'), posts: map(G.dp, 'grants.dp'), members: map(G.mb, 'grants.mb') },
    superusers: strings(G.su, 'grants.su'),
    memberPosts,
    memberCareers,
    onboardingSteps: arr(D.joinList ?? [], 'joinList').map((x, i) => str(obj(x, `joinList[${i}]`).t)).filter(Boolean),
    leaves: arr(D.leave ?? [], 'leave').map((x, i) => obj(x, `leave[${i}]`)).filter(o => str(o.status) === 'bestätigt')
      .map(o => ({ name: str(o.name), fromOn: isoDay(o.from), toOn: isoDay(o.to), reason: str(o.reason) })),
  }
}
