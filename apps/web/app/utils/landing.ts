import type { LandingBlock } from '@eudef/domain'

/* Hilfen für die Bausteine der Landingpage (components/landing) */

export interface LandingMission {
  id: number
  type: string
  title: string
  startsAt: string | Date
  map: string
  zeus: string | null
  builder: string | null
  slots: { taken: number, total: number }
  dlcs: string[]
}

export interface LandingFeaturedMod { name: string, workshopId: string, summary: string }

export interface LandingLiveData {
  org: { name: string, color: string, strength: number, active: number }[]
  online: { teamspeak: number, ingame: number | null } | null
  weekly?: { id: number, weekNo: number, title: string, mission: string, by: string | null, image: string } | null
  donations?: { label: string, goal: number, counted: number, pct: number, reached: boolean } | null
}

/** Live-Daten, die die Bausteine brauchen; jede Quelle kann leer sein */
export interface LandingSources {
  missions: LandingMission[]
  featured: LandingFeaturedMod[]
  live: LandingLiveData
}

export const landingImageUrl = (id: string | undefined) => (id ? `/api/landing/images/${id}` : '')

/** Absätze an Leerzeilen trennen */
export const paragraphs = (text: string | undefined) => (text ?? '').split(/\n\s*\n/).map(p => p.trim()).filter(Boolean)

/** Hat ein Live-Baustein gerade nichts zu zeigen? (Dann blendet er sich aus.) */
export function landingBlockEmpty(b: LandingBlock, src: LandingSources): boolean {
  if (b.type === 'org') return src.live.org.length === 0
  if (b.type === 'online') return src.live.online === null
  if (b.type === 'weekly') return !src.live.weekly
  if (b.type === 'donations') return !src.live.donations
  return false
}

/** Menüeinträge der Kopfzeile aus den sichtbaren Bausteinen */
export function landingMenu(blocks: readonly LandingBlock[]) {
  return blocks.filter(b => b.menu.trim()).map(b => ({ href: `#${b.id}`, label: b.menu.trim() }))
}
