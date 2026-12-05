/**
 * Phase 5: Stammdaten für Missionen aus dem Demo-Datenbestand (`Demo-Datenbestand.json`, EUDEF-Paket):
 * Karten (mit Biom), DLCs, Loadouts, Funkgeräte, Grundfreigabe und Deaktivierung der Rollen, bedingte Freigaben,
 * Team-Vorlagen („Standard“ und weitere), Presets für Gruppen und Trupps, eigene Vorlagen und Begrenzungen.
 *
 * Optional (`--demo-missions`) auch die anstehenden Demo-Missionen mit Rückmeldungen und Belegung –
 * nur zum Ausprobieren auf einer lokalen Datenbank, nicht für den echten Betrieb.
 */
import { and, eq, inArray, isNull, like, or, sql } from 'drizzle-orm'
import { type Database, loadSlotList, type SlotListOwner, saveSlotList, savePreset, schema as s, type StoredGroup, type StoredSlot } from '@eudef/db'
import { approvalIssues, berlinDateTimeToUtc, type GroupDef, nextEventNo, normalizeBriefing, type SlotLimit } from '@eudef/domain'
import { slug } from './parse.ts'

type Tx = Parameters<Parameters<Database['transaction']>[0]>[0]
type Obj = Record<string, unknown>

const obj = (v: unknown): Obj => (v && typeof v === 'object' && !Array.isArray(v) ? v as Obj : {})
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])
const str = (v: unknown) => (typeof v === 'string' ? v : '')
const num = (v: unknown) => (typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' && !Number.isNaN(Number(v)) ? Number(v) : null)

/** Rollen-Schlüssel wie in der Demo: Ziffer am Ende weg („TrpFhr. 1“ → „TrpFhr.“) */
function roleSlug(name: string): string {
  return slug(name.replace(/\s*\d+$/, ''))
}

/** Änderungen im Portal, die der Import überschreiben würde */
export const MISSION_ADMIN_ACTIONS = ['slots.%', 'roles.%', 'catalog.%', 'limits.%']

export interface MissionImportResult {
  counts: Record<string, number>
  warnings: string[]
}

const KIND_BY_ID: Record<string, StoredGroup['kind']> = { zeus: 'fuehrung', fox: 'fuehrung', delta: 'trupp', sierra: 'unterstuetzung', lima: 'unterstuetzung', papa: 'unterstuetzung', oscar: 'unterstuetzung', november: 'unterstuetzung', echo: 'unterstuetzung' }
const SIGNUP: Record<string, (typeof s.SIGNUP_STATUS)[number]> = { Ja: 'yes', Später: 'later', Nein: 'no', Reserve: 'reserve', Urlaub: 'leave' }
const TYPE: Record<string, (typeof s.EVENT_TYPES)[number]> = { HAUPTEVENT: 'main_event', OFFDUTY: 'off_duty', MANÖVER: 'drill', AUSBILDUNG: 'training' }

export async function writeMissionData(db: Database, json: string, opts: { force?: boolean, demoMissions?: boolean } = {}): Promise<MissionImportResult> {
  const D = obj(JSON.parse(json))
  return db.transaction(async (tx: Tx) => {
    const warnings: string[] = []
    const counts: Record<string, number> = {}
    const edits = await tx.select({ n: sql<number>`count(*)` }).from(s.auditLog)
      .where(and(sql`${s.auditLog.actorId} IS NOT NULL`, or(...MISSION_ADMIN_ACTIONS.map(a => like(s.auditLog.action, a)))))
    if (Number(edits[0]?.n ?? 0) > 0 && !opts.force) {
      throw new Error(`Im Portal wurden schon ${edits[0]!.n} Änderungen an Vorlagen, Rollen oder Katalog gespeichert. Der Import würde sie überschreiben; mit --force-missions trotzdem ausführen.`)
    }

    /* Katalog */
    const C = obj(D.catalog)
    const maps = arr(C.maps).map(m => obj(m))
    for (const [i, m] of maps.entries()) await tx.insert(s.catalogMap).values({ name: str(m.name), biome: str(m.biome) || 'wald', sort: i }).onDuplicateKeyUpdate({ set: { biome: str(m.biome) || 'wald', sort: i } })
    for (const [i, n] of arr(C.dlcs).map(String).entries()) await tx.insert(s.catalogDlc).values({ name: n, sort: i }).onDuplicateKeyUpdate({ set: { sort: i } })
    for (const [i, n] of arr(C.loadouts).map(String).entries()) await tx.insert(s.catalogLoadout).values({ name: n, sort: i }).onDuplicateKeyUpdate({ set: { sort: i } })
    const radioDefault = str(C.radioDefault)
    for (const [i, n] of arr(C.radios).map(String).entries()) await tx.insert(s.catalogRadio).values({ name: n, sort: i, isDefault: n === radioDefault }).onDuplicateKeyUpdate({ set: { sort: i, isDefault: n === radioDefault } })
    Object.assign(counts, { Karten: maps.length, DLCs: arr(C.dlcs).length, Loadouts: arr(C.loadouts).length, Funkgeräte: arr(C.radios).length })
    const dlcId = new Map((await tx.select().from(s.catalogDlc)).map(d => [d.name, d.id]))

    /* Rollen: Grundfreigabe, Deaktivierung, Hinweis; fehlende Rollen anlegen */
    const areas = await tx.select().from(s.area)
    const demoAreas = arr(D.areas).map(a => str(obj(a).code))
    const areaIdOfIndex = (i: unknown) => areas.find(a => a.code === demoAreas[Number(i)])?.id ?? null
    const roles = arr(D.roles).map(r => obj(r))
    for (const [i, r] of roles.entries()) {
      const name = str(r.name)
      const areaId = areaIdOfIndex(r.area)
      if (!areaId) {
        warnings.push(`Rolle „${name}“: Bereich unbekannt – übersprungen.`)
        continue
      }
      const sl = roleSlug(name)
      const [row] = await tx.select({ id: s.role.id }).from(s.role).where(eq(s.role.slug, sl))
      const values = { baseUnlock: r.base === true, disabled: r.off === true, hint: str(r.hint).slice(0, 255), sort: i, areaId }
      if (row) await tx.update(s.role).set(values).where(eq(s.role.id, row.id))
      else await tx.insert(s.role).values({ name, slug: sl, ...values })
    }
    counts.Rollen = roles.length
    const roleRows = await tx.select({ id: s.role.id, slug: s.role.slug, name: s.role.name, areaId: s.role.areaId }).from(s.role)
    const roleBySlug = new Map(roleRows.map(r => [r.slug, r]))
    const roleOf = (name: string) => roleBySlug.get(roleSlug(name)) ?? roleBySlug.get(slug(name))

    /* Bedingte Freigaben */
    await tx.delete(s.unlockRule)
    for (const [i, r] of arr(D.ulRules).map(x => obj(x)).entries()) {
      const ifRole = roleOf(str(r.if))
      const targets = arr(r.then).map(t => roleOf(String(t))).filter(x => !!x)
      if (!ifRole || !targets.length) {
        warnings.push(`Bedingte Freigabe „${str(r.if)}“: Rolle unbekannt – übersprungen.`)
        continue
      }
      const res = await tx.insert(s.unlockRule).values({ ifRoleId: ifRole.id, minLevel: code(r.min), thenLevel: code(r.to), sort: i })
      await tx.insert(s.unlockRuleTarget).values(targets.map(t => ({ ruleId: res[0].insertId, roleId: t!.id })))
    }
    counts['Bedingte Freigaben'] = arr(D.ulRules).length

    /* Personen */
    const members = await tx.select({ id: s.member.id, callsign: s.member.callsign }).from(s.member)
    const memberByName = new Map(members.map(m => [m.callsign.toLowerCase(), m.id]))
    const memberId = (name: string) => (name ? memberByName.get(name.toLowerCase()) ?? null : null)

    const toGroup = (raw: unknown, where: string): StoredGroup => {
      const g = obj(raw)
      const id = str(g.id) || 'team'
      const squads = arr(g.trupps).map(t => obj(t)).map(t => ({ key: str(t.id).slice(0, 8), name: str(t.name) || 'Trupp', note: str(t.note) }))
      const slots: StoredSlot[] = []
      for (const x of arr(g.slots).map(y => obj(y))) {
        const role = roleOf(str(x.role))
        if (!role) {
          warnings.push(`${where}: Rolle „${str(x.role)}“ unbekannt – Slot übersprungen.`)
          continue
        }
        const fix = str(x.fix)
        const fixedMemberId = memberId(fix)
        if (fix && !fixedMemberId) warnings.push(`${where}: fester Inhaber „${fix}“ ohne Akte – Slot bleibt ohne feste Besetzung.`)
        slots.push({
          roleId: role.id,
          areaId: areaIdOfIndex(x.a ?? 0) ?? role.areaId,
          condition: condition(x.c),
          squadKey: str(x.t).slice(0, 8),
          fixedMemberId,
          buddyTeam: num(x.bt) || null,
          note: str(x.note),
          dlcIds: arr(x.dlc).map(n => dlcId.get(String(n))).filter((n): n is number => !!n),
        })
      }
      const mode = str(g.mode) === 'wb' ? 'on_demand' : str(g.mode) === 'off' ? 'off' : 'on'
      const kind = (['fuehrung', 'gruppe', 'unterstuetzung', 'trupp'].includes(str(g.kind)) ? str(g.kind) : KIND_BY_ID[id] ?? 'gruppe') as StoredGroup['kind']
      return { key: id, name: str(g.name) || 'Team', kind, side: str(g.side), mode, isOpen: g.open === true, note: str(g.note), squads, slots }
    }

    /* Team-Vorlagen: „Standard“ = templates, weitere = teamSets */
    const sets = arr(D.teamSets).map(x => obj(x))
    const saveSet = async (name: string, isStandard: boolean, groups: unknown[], ownerMemberId: number | null, sort: number) => {
      const [row] = await tx.select({ id: s.teamSet.id }).from(s.teamSet)
        .where(and(eq(s.teamSet.name, name), ownerMemberId === null ? isNull(s.teamSet.ownerMemberId) : eq(s.teamSet.ownerMemberId, ownerMemberId)))
      const id = row?.id ?? (await tx.insert(s.teamSet).values({ name, isStandard, ownerMemberId, sort }))[0].insertId
      if (row) await tx.update(s.teamSet).set({ isStandard, sort }).where(eq(s.teamSet.id, id))
      const owner: SlotListOwner = { teamSetId: id }
      await saveSlotList(tx, owner, groups.map(g => toGroup(g, `Vorlage „${name}“`)))
      return id
    }
    let setCount = 0
    for (const [i, t] of sets.entries()) {
      const isStd = t.std === true || str(t.id) === 'std'
      await saveSet(str(t.name) || 'Standard', isStd, isStd ? arr(D.templates) : arr(t.groups), null, i)
      setCount++
    }
    if (!sets.some(t => t.std === true || str(t.id) === 'std')) {
      await saveSet('Standard', true, arr(D.templates), null, 0)
      setCount++
    }
    counts['Team-Vorlagen'] = setCount

    /* Presets */
    const P = obj(D.presets)
    await tx.delete(s.slotGroup).where(and(isNull(s.slotGroup.teamSetId), isNull(s.slotGroup.missionId)))
    for (const g of arr(P.groups)) await savePreset(tx, null, toGroup(g, 'Preset'))
    for (const g of arr(P.trupps)) await savePreset(tx, null, { ...toGroup(g, 'Trupp-Preset'), kind: 'trupp' })
    counts.Presets = arr(P.groups).length + arr(P.trupps).length
    let own = 0
    for (const [name, mine] of Object.entries(obj(P.mine))) {
      const mid = memberId(name)
      if (!mid) {
        warnings.push(`Eigene Vorlagen von „${name}“: keine Akte – übersprungen.`)
        continue
      }
      const M = obj(mine)
      for (const g of arr(M.groups)) await savePreset(tx, mid, toGroup(g, `Eigene Vorlage von ${name}`))
      for (const g of arr(M.trupps)) await savePreset(tx, mid, { ...toGroup(g, `Eigene Vorlage von ${name}`), kind: 'trupp' })
      for (const [i, set] of arr(M.sets).map(x => obj(x)).entries()) await saveSet(str(set.name) || 'Eigene Vorlage', false, arr(set.groups), mid, i)
      own += arr(M.groups).length + arr(M.trupps).length + arr(M.sets).length
    }
    counts['Eigene Vorlagen'] = own

    /* Begrenzungen */
    await tx.delete(s.slotLimit)
    for (const [i, r] of arr(D.rules).map(x => obj(x)).entries()) {
      const ids = [...new Set(arr(r.roles).map(n => roleOf(String(n))?.id).filter((n): n is number => !!n))]
      if (!ids.length) {
        warnings.push(`Begrenzung ${str(r.id)}: keine bekannte Rolle – übersprungen.`)
        continue
      }
      const scope = (['mission', 'team', 'gruppe', 'trupp', 'fuehrung'].includes(str(r.scope)) ? str(r.scope) : 'mission') as SlotLimit['scope']
      const res = await tx.insert(s.slotLimit).values({ scope, perRole: r.each === true, min: num(r.min), max: num(r.max), note: str(r.note).slice(0, 255), sort: i })
      await tx.insert(s.slotLimitRole).values(ids.map(roleId => ({ limitId: res[0].insertId, roleId })))
    }
    counts.Begrenzungen = arr(D.rules).length

    if (opts.demoMissions) counts['Demo-Missionen'] = await writeDemoMissions(tx, D, { toGroup, memberId, dlcId, warnings })
    return { counts, warnings }
  })
}

function code(v: unknown): 'X' | '1' | '2' | 'N' {
  const c = String(v)
  return c === 'X' || c === '1' || c === '2' ? c : 'N'
}

function condition(c: unknown): s.SlotCondition | null {
  if (c === 'wb') return { k: 'wb' }
  if (c === 'E') return { k: 'E' }
  const o = obj(c)
  switch (o.k) {
    case 'total': return { k: 'total', n: num(o.n) ?? 0 }
    case 'count': return { k: 'count', group: str(o.team), n: num(o.n) ?? 0 }
    case 'full': return { k: 'full', teams: arr(o.teams).map(String) }
    case 'slots': return { k: 'slots', slots: arr(o.keys).map(String) }
    case 'einst': return { k: 'E' }
    case 'multi': return { k: 'multi', op: o.op === 'or' ? 'or' : 'and', parts: arr(o.parts).map(condition).filter((p): p is s.SlotCondition => !!p) }
    default: return null
  }
}

async function writeDemoMissions(tx: Tx, D: Obj, ctx: { toGroup: (g: unknown, where: string) => StoredGroup, memberId: (n: string) => number | null, dlcId: Map<string, number>, warnings: string[] }) {
  const maps = new Map((await tx.select().from(s.catalogMap)).map(m => [m.name, m.id]))
  const loadouts = new Map((await tx.select().from(s.catalogLoadout)).map(m => [m.name, m.id]))
  const [std] = await tx.select({ id: s.teamSet.id }).from(s.teamSet).where(eq(s.teamSet.isStandard, true))
  const areas = await tx.select({ id: s.area.id, name: s.area.name }).from(s.area)
  const roles = await tx.select({ id: s.role.id, name: s.role.name, areaId: s.role.areaId }).from(s.role)
  const limits = await tx.select().from(s.slotLimit)
  const limitRoles = await tx.select().from(s.slotLimitRole)
  const ctxA = {
    limits: limits.map(l => ({ id: l.id, roleIds: limitRoles.filter(r => r.limitId === l.id).map(r => r.roleId), perRole: l.perRole, scope: l.scope, min: l.min, max: l.max, note: l.note })),
    roleName: (id: number) => roles.find(r => r.id === id)?.name ?? '',
    areaName: (id: number) => areas.find(a => a.id === id)?.name ?? '',
    stdArea: (id: number) => roles.find(r => r.id === id)?.areaId ?? 0,
  }
  const used = [
    ...(await tx.select({ n: s.operation.eventNo }).from(s.operation)).map(r => r.n),
    ...(await tx.select({ n: s.mission.eventNo }).from(s.mission)).map(r => r.n),
  ]
  // Wiederholbar: alte Demo-Missionen gleichen Titels entfernen
  const titles = arr(D.missions).map(m => str(obj(m).title))
  if (titles.length) await tx.delete(s.mission).where(inArray(s.mission.title, titles))
  const signups = obj(D.signup)
  const comments = obj(D.signupComment)
  const assigns = obj(D.slotAssign)
  const offReq = obj(D.offReq)
  let n = 0
  const missions = arr(D.missions).map(m => obj(m)).sort((a, b) => str(a.start).localeCompare(str(b.start)))
  for (const m of missions) {
    const startsAt = new Date(str(m.start))
    const times = /(\d{1,2}:\d{2})\D+(\d{1,2}:\d{2})/.exec(str(m.time))
    const day = startsAt.toISOString().slice(0, 10)
    const endSame = times ? berlinDateTimeToUtc(day, times[2]!) : new Date(startsAt.getTime() + 4 * 36e5)
    const endsAt = endSame <= startsAt ? new Date(endSame.getTime() + 864e5) : endSame
    const eventNo = nextEventNo(used)
    used.push(eventNo)
    const map = str(m.map)
    const builder = ctx.memberId(str(m.builder))
    const res = await tx.insert(s.mission).values({
      eventNo,
      type: TYPE[str(m.type)] ?? 'main_event',
      status: 'published',
      title: str(m.title),
      startsAt,
      endsAt,
      mapId: maps.get(map) ?? null,
      mapName: maps.has(map) ? '' : map,
      loadoutId: loadouts.get(str(m.loadout)) ?? null,
      builderId: builder,
      createdById: ctx.memberId(str(m.by)) ?? builder,
      signupOpensAt: m.openAt ? new Date(str(m.openAt)) : m.pubAt ? new Date(Number(m.pubAt)) : null,
      publishedAt: m.pubAt ? new Date(Number(m.pubAt)) : new Date(),
      limitsOverridden: m.noLimits === true,
      sourceTeamSetId: std?.id ?? null,
    })
    const missionId = res[0].insertId
    const zeus = arr(m.zeus).map(z => ctx.memberId(String(z))).filter((z): z is number => !!z)
    if (zeus.length) await tx.insert(s.missionZeus).values([...new Set(zeus)].map((memberId, i) => ({ missionId, memberId, position: i + 1 })))
    const dlcs = arr(m.dlcs).map(d => ctx.dlcId.get(String(d))).filter((d): d is number => !!d)
    if (dlcs.length) await tx.insert(s.missionDlc).values(dlcs.map(dlcId => ({ missionId, dlcId })))
    const ups = arr(m.up).map(u => arr(u)).filter(u => /UP/.test(str(u[0])))
    for (const [i, u] of ups.slice(0, 2).entries()) await tx.insert(s.missionUptier).values({ missionId, stage: i + 1, at: new Date(str(u[2])) })
    if (m.op) await tx.insert(s.briefing).values({ missionId, data: normalizeBriefing(m.op) as Record<string, unknown> })
    const groups = arr(m.groups).map(g => ctx.toGroup(g, `Mission „${str(m.title)}“`))
    await saveSlotList(tx, { missionId }, groups)
    // Genehmigung: in der Demo genehmigte Missionen gelten mit ihrem jetzigen Stand als genehmigt
    if (m.appr) {
      const stdGroups = std ? await loadSlotList(tx, { teamSetId: std.id }) : null
      const keys = approvalIssues(groups as GroupDef[], m.noLimits === true, stdGroups as GroupDef[] | null, ctxA).map(i => i.key)
      await tx.insert(s.missionApproval).values({ missionId, snapshot: groups, approvedKeys: keys, approvedAt: new Date() })
    }
    // Belegung, Rückmeldungen, Kommentare
    const id = str(m.id)
    const slotIds = new Map<string, number>()
    for (const g of await loadSlotList(tx, { missionId })) g.slots.forEach((x, i) => slotIds.set(`${g.key}:${i}`, x.id!))
    const taken = new Set<number>()
    for (const [key, name] of Object.entries(obj(assigns[id]))) {
      const memberId = ctx.memberId(String(name))
      const slotId = slotIds.get(key)
      if (!memberId || !slotId || taken.has(memberId)) continue
      taken.add(memberId)
      await tx.insert(s.slotAssignment).values({ missionId, slotId, memberId })
    }
    const st = obj(signups[id])
    const cm = obj(comments[id])
    for (const name of new Set([...Object.keys(st), ...Object.keys(cm)])) {
      const memberId = ctx.memberId(name)
      const status = SIGNUP[str(st[name])]
      if (!memberId || !status) continue
      await tx.insert(s.signup).values({ missionId, memberId, status, comment: str(cm[name]).slice(0, 512) })
    }
    for (const [name, r] of Object.entries(obj(offReq[id]))) {
      const memberId = ctx.memberId(name)
      const o = obj(r)
      if (!memberId) continue
      await tx.insert(s.drillAbsenceRequest).values({ missionId, memberId, status: o.st === 'ok' ? 'approved' : o.st === 'abgelehnt' ? 'rejected' : 'pending', requestedById: ctx.memberId(str(o.by)), decisionReason: str(obj(o.dec).why) })
    }
    n++
  }
  return n
}
