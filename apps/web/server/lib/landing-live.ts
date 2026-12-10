/**
 * Live-Daten für Bausteine der Landingpage (06.10), die nicht schon eigene öffentliche Endpunkte haben:
 * „Unsere Struktur“ (Stärke je Einheit), „Gerade online“ (TeamSpeak) und „Spendenziel“. Nur Anzahlen, keine Namen.
 */
import { publicDonationGoal } from './donations.ts'
import { featureEnabled } from './feature-flags.ts'
import { publicWeekly } from './gallery.ts'
import { orgUnitTiles } from './org-chart.ts'
import type { Db } from './people.ts'
import type { TsEnvDefaults } from './teamspeak/config.ts'
import { teamspeakPresence } from './teamspeak/presence.ts'

export interface LandingLive {
  org: { name: string, color: string, strength: number, active: number }[]
  /** null = kein TeamSpeak-Abgleich oder Stand veraltet; dann blendet sich der Baustein aus */
  online: { teamspeak: number, ingame: number | null } | null
  /** Bild der Woche aus der Einsatz-Galerie; null = nicht freigegeben oder keine Stimmen */
  weekly: { id: number, weekNo: number, title: string, mission: string, by: string | null, image: string } | null
  /** Spendenziel (Paket 6): nur wenn eingeschaltet, Ort Startseite, Summe öffentlich und Schalter für alle */
  donations: { label: string, goal: number, counted: number, pct: number, reached: boolean } | null
}

export async function landingLive(db: Db, env: TsEnvDefaults, now = new Date()): Promise<LandingLive> {
  const [tiles, presence, weekly, donations] = await Promise.all([
    orgUnitTiles(db, now).catch(() => []),
    teamspeakPresence(db, env, now).catch(() => ({ enabled: false as const })),
    publicWeekly(db, now).catch(() => null),
    featureEnabled(db, 'shop.donations', null).then(on => (on ? publicDonationGoal(db, now) : null)).catch(() => null),
  ])
  const org = tiles.filter(t => t.kind !== 'unassigned' && t.strength > 0).map(t => ({ name: t.name, color: t.color, strength: t.strength, active: t.active }))
  const online = presence.enabled && presence.at && !presence.stale
    ? { teamspeak: presence.ingame.length + presence.others.length, ingame: presence.ingameConfigured ? presence.ingame.length : null }
    : null
  return { org, online, weekly, donations }
}
