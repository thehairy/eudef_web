/**
 * Navigation des Einsatzportals (Adminpanel › Portal & Rechte › Navigation, nur Superuser): Reihenfolge, Bezeichnung
 * und Sichtbarkeit je Punkt, gespeichert als setting `portalNav` (Regeln in @eudef/domain portal-nav.ts).
 * /api/auth/me liefert jeder Person nur, was sie davon braucht: Reihenfolge, Bezeichnungen der für sie sichtbaren
 * Punkte, welche Punkte sie nicht sieht und welche Seiten sie nicht öffnen darf.
 */
import { eq, schema as s } from '@eudef/db'
import {
  arrangeNav, blockedNavPaths, normalizePortalNavSettings, PORTAL_NAV, PORTAL_NAV_SETTING, type PortalNavSettings,
} from '@eudef/domain'
import { isFeatureTester } from './feature-flags.ts'
import type { Actor } from './member-admin.ts'
import type { Db } from './people.ts'

const KNOWN = PORTAL_NAV.map(n => n.to)

export async function loadPortalNavSettings(db: Db): Promise<PortalNavSettings> {
  const [row] = await db.select({ value: s.setting.value }).from(s.setting).where(eq(s.setting.key, PORTAL_NAV_SETTING)).limit(1)
  return normalizePortalNavSettings(row?.value, KNOWN)
}

export async function savePortalNavSettings(db: Db, actor: Actor, input: unknown): Promise<PortalNavSettings> {
  const value = normalizePortalNavSettings(input, KNOWN)
  await db.insert(s.setting).values({ key: PORTAL_NAV_SETTING, value, updatedById: actor.id })
    .onDuplicateKeyUpdate({ set: { value, updatedById: actor.id } })
  await db.insert(s.auditLog).values({
    actorId: actor.id,
    action: 'portalNav.settings',
    entity: 'setting',
    entityId: PORTAL_NAV_SETTING,
    data: { changed: Object.keys(value.items).length, reordered: value.order.length > 0 },
  })
  return value
}

export interface ViewerNav {
  order: string[]
  /** Eigene Bezeichnungen der Punkte, die diese Person sieht */
  labels: Record<string, string>
  /** Nicht in der Navigation (Stufe nicht erfüllt oder ausgeblendet) */
  hidden: string[]
  /** Seiten, die diese Person nicht öffnen darf */
  blocked: string[]
}

/** Für /api/auth/me: Navigation dieser Person (null = nicht freigeschaltet, dann gilt der Code) */
export async function navFor(db: Db, viewer: { id: number, isSuperuser: boolean } | null): Promise<ViewerNav | null> {
  if (!viewer) return null
  const settings = await loadPortalNavSettings(db)
  if (!settings.order.length && !Object.keys(settings.items).length) return { order: [], labels: {}, hidden: [], blocked: [] }
  const who = { isSuperuser: viewer.isSuperuser, isTester: viewer.isSuperuser ? false : await isFeatureTester(db, viewer.id) }
  const arranged = arrangeNav(PORTAL_NAV, settings)
  const blocked = blockedNavPaths(arranged, who)
  // Ausgeblendet ist ein Punkt auch für Superuser; ein ausgeblendeter Hauptpunkt nimmt seine Unterpunkte mit
  const hidden = new Set(blocked)
  let headHidden = false
  for (const it of arranged) {
    const own = it.visibility === 'off' || hidden.has(it.to)
    if (!it.sub) headHidden = own
    if (own || (it.sub && headHidden)) hidden.add(it.to)
  }
  const labels: Record<string, string> = {}
  for (const [to, o] of Object.entries(settings.items)) if (o.label && !hidden.has(to)) labels[to] = o.label
  return { order: settings.order, labels, hidden: [...hidden], blocked }
}
