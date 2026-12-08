/**
 * 05 Lexikon & Technik: Bereiche mit Weitergaben, Rangordnung je Laufbahn mit Beförderungszeiten aus der
 * Ø Missionsdauer, Guides. Rangordnung und Bereiche lesen die Stammdaten (Import, später 06.2/06.4) live.
 */
import { asc, eq, schema as s } from '@eudef/db'
import { rankDaysText } from '@eudef/domain'
import { z } from 'zod'
import { activeCalcRules } from './calc-rules.ts'
import { type Actor, ServiceError } from './member-admin.ts'
import { type Db, insigniaOf } from './people.ts'
import { loadPromotionAreaLabels } from './promotions.ts'

/** Stundenzahl wie in der Demo: höchstens zwei Nachkommastellen, Komma */
export const fmtHours = (n: number) => (Math.round(n * 100) / 100).toString().replace('.', ',')
const fmtFactor = (f: number) => String(f).replace('.', ',')

export async function lexiconData(db: Db) {
  const [areas, transfers, groups, tracks, ranks, ops, guides, labels, calc] = await Promise.all([
    db.select().from(s.area).orderBy(asc(s.area.sort), asc(s.area.id)),
    db.select().from(s.areaTransfer),
    db.select().from(s.rankGroup).orderBy(asc(s.rankGroup.sort), asc(s.rankGroup.id)),
    db.select({ id: s.rankTrack.id, name: s.rankTrack.name, career: s.career.name }).from(s.rankTrack)
      .innerJoin(s.career, eq(s.career.id, s.rankTrack.careerId)).orderBy(asc(s.rankTrack.sort), asc(s.rankTrack.id)),
    db.select().from(s.rank).orderBy(asc(s.rank.sort), asc(s.rank.id)),
    db.select({ type: s.operation.type, durationHours: s.operation.durationHours, offDutyCounted: s.operation.offDutyCounted }).from(s.operation),
    loadGuides(db),
    loadPromotionAreaLabels(db),
    activeCalcRules(db),
  ])
  /* Ø Missionsdauer und Tage nach der Rechenregel „Beförderung“, die gerade zählt */
  const { missionStats, rankDays } = calc.promotion
  const stats = missionStats(ops)
  const areaName = new Map(areas.map(a => [a.id, a.name]))
  const groupOf = new Map(groups.map(g => [g.id, g]))
  return {
    areas: areas.map((a) => {
      const out = transfers.filter(t => t.fromAreaId === a.id && t.toAreaId !== a.id && areaName.has(t.toAreaId))
      return {
        code: a.code,
        name: a.name,
        color: a.color,
        rules: out.length ? `gibt weiter: ${out.map(t => `${areaName.get(t.toAreaId)} × ${fmtFactor(t.factor)}`).join(', ')}` : 'keine Weitergabe',
      }
    }),
    /** Kürzel und Namen der Bereiche der Beförderungsvoraussetzungen aus 06.2 */
    labels,
    rankGroups: groups.map(g => ({ name: g.name, color: g.color })),
    stats: {
      avgText: `${fmtHours(stats.avg)} h`,
      basis: `${stats.mainEvents} Hauptevents${stats.countedOffDuties ? ` + ${stats.countedOffDuties} gewertete Offduties` : ''}`,
    },
    tracks: tracks.map(t => ({
      name: t.name,
      career: `Laufbahn ${t.career}`,
      rows: ranks.filter(r => r.trackId === t.id).map((r) => {
        const g = groupOf.get(r.groupId)
        const sub = [r.func, r.note, r.extraRequirement, r.platoonLeadHours ? `${labels.platoonLead.code} ${fmtHours(r.platoonLeadHours)} h` : '', r.missionSupportHours ? `${labels.missionSupport.code} ${fmtHours(r.missionSupportHours)} h` : '']
          .filter(Boolean).join(' · ')
        return {
          id: r.id,
          name: r.name,
          abbr: r.abbr,
          insignia: insigniaOf(r),
          groupColor: g?.color ?? '#7C8595',
          appointment: r.appointment,
          ki: r.kiHours ? fmtHours(r.kiHours) : '–',
          kiTotal: r.kiTotalHours ? fmtHours(r.kiTotalHours) : '–',
          lead: r.leadHours ? fmtHours(r.leadHours) : '–',
          days: rankDaysText(rankDays({ kiHours: r.kiHours, minTimeFactor: r.minTimeFactor, fixedMinDays: r.fixedMinDays, fixedRegularDays: r.fixedRegularDays }, stats.avg)),
          sub,
        }
      }),
    })).filter(t => t.rows.length),
    guides,
  }
}

/* ------------------------------------------------------------------ Guides */

export const GUIDES_KEY = 'lexicon.guides'

export const Guide = z.object({
  code: z.string().trim().max(8),
  title: z.string().trim().min(1).max(120),
  /** Leer = noch kein Guide („folgt“); `#rangordnung` springt zur Rangordnung dieser Seite */
  url: z.string().trim().max(500).refine(u => u === '' || u.startsWith('#') || /^https:\/\/\S+$/.test(u), 'Adresse mit https:// oder #anker'),
})
export type Guide = z.infer<typeof Guide>

/** Guides der Demo; Adressen trägt die Verwaltung ein */
export const DEFAULT_GUIDES: Guide[] = [
  { code: 'ACE', title: 'Medizinsystem & Interaktionsmenü', url: '' },
  { code: 'ACRE', title: 'Funkgeräte, Netze & Funkdisziplin', url: '' },
  { code: 'PERF', title: 'Performance-Optimierung', url: '' },
  { code: 'RANG', title: 'Ränge & Beförderungen', url: '#rangordnung' },
]

export async function loadGuides(db: Db): Promise<Guide[]> {
  const [row] = await db.select({ value: s.setting.value }).from(s.setting).where(eq(s.setting.key, GUIDES_KEY))
  if (!row) return DEFAULT_GUIDES
  const parsed = z.array(Guide).safeParse(row.value)
  return parsed.success ? parsed.data : DEFAULT_GUIDES
}

/** Guides speichern (mit modset.edit, Bereich Technik) */
export async function saveGuides(db: Db, actor: Actor, guides: Guide[]) {
  if (guides.length > 30) throw new ServiceError('Höchstens 30 Guides.')
  await db.insert(s.setting).values({ key: GUIDES_KEY, value: guides, updatedById: actor.id })
    .onDuplicateKeyUpdate({ set: { value: guides, updatedById: actor.id } })
  await db.insert(s.auditLog).values({ actorId: actor.id, action: 'lexicon.guides', entity: 'setting', entityId: GUIDES_KEY, data: { count: guides.length } })
  return { ok: true }
}
